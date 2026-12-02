# Auth, Edição, Gráfico e Período: plano de implementação

> **Para agents:** execute tarefa por tarefa, em TDD (teste falhando → implementação → teste verde). Use checkbox (`- [ ]`). Os contratos estão na spec `docs/superpowers/specs/2026-12-02-auth-edicao-grafico-design.md` (§ citadas abaixo). Em divergência, a spec manda; o que ela não cobrir volta para o ARQUITETO_MOBILE_APP. **Workers não commitam.** Processos longos (docker, suíte completa, migrations no banco dev) são do Orquestrador.

**Goal:** login/cadastro com sessão, edição e exclusão de registros, e Histórico com período (semana, mês, ano), resumo e pizza de gastos por categoria.

**Architecture:** o backend ganha `users`/`user_sessions` (token opaco, sha256 no banco) e uma dependência `get_current_user` que protege as rotas de registros e de voz; os registros passam a ter dono. O Histórico consome `summary` (agregado em SQL) e `PATCH`/`DELETE`. O front guarda o token no AsyncStorage, injeta Bearer em `api.ts` e alterna as rotas por um `AuthContext`.

**Tech Stack:** FastAPI, SQLAlchemy async, Alembic, Postgres 18, pytest; Expo SDK 58, React Navigation 7, react-native-svg, @react-native-async-storage/async-storage, Jest.

---

## Etapas, donos e ordem

| Etapa | Dono | Modelo | Risco | Depende de |
|---|---|---|---|---|
| **B4** Schema e migration de ownership | BACKEND_MOBILE_APP | **Opus** | irreversível (DELETE), Postgres real obrigatório | — |
| **B5** Auth e proteção das rotas | BACKEND_MOBILE_APP | **Opus** | segurança, blast radius (todas as rotas e testes) | B4 |
| **B6** Período, summary, PATCH, DELETE, categories | BACKEND_MOBILE_APP | Sonnet | contrato fechado | B5 |
| **F6** Auth no app | FRONTEND_MOBILE_APP | **Opus** | `api.ts` compartilhado, navegação raiz | contrato §4.1 (pode começar já, com mocks) |
| **F7** Período, resumo e pizza | FRONTEND_MOBILE_APP | Sonnet | — | F6 (HistoryScreen autenticado); contrato §4.3 |
| **F8** Modal de edição e exclusão | FRONTEND_MOBILE_APP | Sonnet | — | F7 (mesmo arquivo `HistoryScreen.tsx`) |
| **O3** E2E rodada 2 (cenários 10–21) | QA E2E (via Orquestrador) | — | — | B6 + F8, migration aplicada no banco dev com aval do usuário |

Paralelismo: a trilha backend (B4 → B5 → B6) e a trilha frontend (F6 → F7 → F8) correm em paralelo, porque o front testa com mocks na fronteira do service. A integração real é no O3. A revisão de código de cada etapa fica com o Opus (política global).

Gates:
- Backend: `docker compose run --rm backend pytest -m "not migrations" -q` verde. Na B4 também `pytest -m migrations -q`.
- Frontend: `docker compose run --rm checks` (lint, tsc e Jest) verde.

Base de código: as mudanças não commitadas atuais (upload XHR em `api.ts`/`recordService.ts`, MIME 3gp/amr em `voice_records.py`) **são preservadas**.

---

## B4: schema e migration (BACKEND, Opus)

Spec: §3.

### Task B4.1: modelos ORM

**Files:**
- Create: `backend/app/models/user.py`, `backend/app/models/user_session.py`
- Modify: `backend/app/models/financial_record.py`, `backend/app/models/__init__.py`

- [ ] `User` e `UserSession` usam o **mesmo** `Base` de `financial_record.py` e seguem exatamente as colunas, constraints e nomes da §3.1/§3.2.
- [ ] `FinancialRecord.user_id` com `ForeignKey("users.id", ondelete="CASCADE")`, `nullable=False`; adicionar o `Index("ix_financial_records_user_id_created_at", "user_id", created_at.desc())` em `__table_args__` para o `create_all` dos testes ficar igual à migration.
- [ ] Exportar `User` e `UserSession` em `app/models/__init__.py`; conferir que `alembic/env.py` enxerga o metadata.

### Task B4.2: fábricas de teste

**Files:** Modify: `backend/tests/support/factories.py`

- [ ] `create_user(session, username=None, password="senha-teste-123")` com username único (`f"user_{unique_tag()}"`), hash via `hash_password` (B5.1). Até a B5 existir, usar um `password_hash` fixo de placeholder e trocar na B5.
- [ ] `record_kwargs(user_id, **overrides)` e `create_record(session, user, **overrides)` exigem dono. Ajustar todos os chamadores: `tests/db/test_financial_record_repository.py`, `tests/api/test_voice_records_api.py`, `tests/api/test_voice_records_debug.py`, `tests/unit/test_voice_record_service.py`, `tests/api/test_financial_records_api.py`. Cada teste cria o próprio usuário.
- [ ] `tests/conftest.py`: o `test_engine` roda `drop_all` + `create_all` **uma vez por sessão de pytest** (flag de módulo), porque o `vocal_finance_test` atual não tem `user_id` e o `create_all` não altera tabela existente (spec §5).
- [ ] Rodar `pytest tests/db -q` → verde.

### Task B4.3: migration 0002 (TDD com Postgres real)

**Files:**
- Create: `backend/alembic/versions/0002_add_users_and_ownership.py`
- Modify: `backend/tests/migrations/test_migrations.py` (extrair para `tests/support/migrations.py` o harness de criar/derrubar banco descartável, hoje inline, e reusar nos cenários novos, conforme AGENTS.md §5)

- [ ] Escrever os 4 cenários da spec §9.3 como testes `@pytest.mark.migrations`:
  - `test_upgrade_clean_creates_users_and_ownership`
  - `test_upgrade_from_0001_deletes_orphan_records`: upgrade até `"0001"`, `INSERT` de 2 registros, upgrade `"head"`, `count = 0`, `user_id` com `nullable False`
  - `test_downgrade_then_upgrade`
  - `test_upgrade_with_existing_nullable_user_id_column`: em `"0001"`, `ALTER TABLE financial_records ADD COLUMN user_id UUID`, upgrade `"head"` sem erro
  - ajustar `test_upgrade_clean_and_reapply`: o `downgrade -1` agora volta para `0001`, então a asserção muda (a tabela `financial_records` continua existindo; `users` não)
- [ ] Rodar `docker compose run --rm backend pytest -m migrations -q` → FAIL (a migration não existe).
- [ ] Implementar a `0002` seguindo os passos 1–8 da §3.4, cada um guardado pelo inspector. Recriar o `inspector` depois de mudanças DDL antes de reinspecionar (cache). Nullable via `inspector.get_columns`, FK via `inspector.get_foreign_keys`, índices via `inspector.get_indexes`.
- [ ] Rodar os testes de migration → PASS. Rodar `pytest -m "not migrations" -q` → verde.
- [ ] Informar ao Orquestrador: "B4 pronta; aplicar no banco dev exige confirmação do usuário (apaga N registros sem dono)". Incluir o comando `docker compose run --rm backend alembic upgrade head`. **Não aplicar no banco dev.**

---

## B5: auth (BACKEND, Opus)

Spec: §4.0, §4.1, §4.4, §8.

### Task B5.1: regras puras

**Files:**
- Create: `backend/app/services/password_hasher.py`, `backend/app/services/auth_rules.py`
- Test: `backend/tests/unit/test_password_hasher.py`, `backend/tests/unit/test_auth_rules.py`

- [ ] Testes primeiro:
  - `test_hash_then_verify_true`, `test_verify_wrong_password_false`, `test_same_password_different_hashes`, `test_hash_format_prefix_scrypt`
  - `test_normalize_username_strips_and_lowercases`, `test_validate_username_limits` (2, 3, 30 e 31 caracteres, caractere inválido `-`, espaço)
  - `test_validate_password_limits` (5, 6, 128 e 129)
  - `test_hash_token_is_sha256_hex`
- [ ] Rodar → FAIL. Implementar com as assinaturas abaixo. Rodar → PASS.

```python
def hash_password(password: str) -> str: ...
def verify_password(password: str, stored_hash: str) -> bool: ...
def normalize_username(raw: str) -> str: ...
def is_valid_username(username: str) -> bool: ...
def is_valid_password(password: str) -> bool: ...
def hash_token(token: str) -> str: ...
```

- [ ] Trocar o placeholder de `create_user` (B4.2) por `hash_password`.

### Task B5.2: repositórios

**Files:**
- Create: `backend/app/repositories/user_repository.py`, `backend/app/repositories/session_repository.py`
- Test: `backend/tests/db/test_user_repository.py`, `backend/tests/db/test_session_repository.py`

- [ ] `UserRepository(session)`: `get_by_username(username) -> User | None`, `get_by_id(id)`, `create(username, password_hash) -> User`. Este último propaga `IntegrityError`; quem trata é o service.
- [ ] `SessionRepository(session)`: `create(user_id, token_hash, expires_at)`, `find_valid_user(token_hash) -> User | None` (join com `users`, `WHERE token_hash = :h AND expires_at > now()` no SQL), `delete_by_token_hash(token_hash)`.
- [ ] Testes db: username duplicado levanta `IntegrityError`; sessão expirada devolve None; delete remove.

### Task B5.3: service, dependência e rotas

**Files:**
- Create: `backend/app/services/auth_service.py`, `backend/app/core/auth.py`, `backend/app/schemas/auth.py`, `backend/app/routers/auth.py`
- Modify: `backend/app/main.py`, `backend/tests/conftest.py`, `backend/tests/support/factories.py` (`create_session(session, user, expires_at=None) -> str` devolve o token puro)
- Test: `backend/tests/api/test_auth_api.py`

- [ ] `AuthRequest` só com `username: str` e `password: str`, sem constraints de Pydantic (§4.1). `IntegrityError` no cadastro → `await session.rollback()` → 409. `created_at`/`expires_at` calculados no service a partir de `datetime.now(timezone.utc)`.
- [ ] `AuthService(session)`: `register(username, password) -> tuple[User, str]`, `login(username, password) -> tuple[User, str]`, `logout(token)`. Levanta `AppError` com os códigos da §4.1. Sessão de 30 dias. Usuário inexistente no login roda `verify_password` contra um hash dummy fixo (constante gerada uma vez no módulo).
- [ ] `get_current_user(authorization: str | None = Header(default=None), session = Depends(get_session)) -> User`, com 401 `UNAUTHORIZED` (§4.0). Aceita só o prefixo `Bearer ` (case-insensitive) e um token não vazio.
- [ ] `app/main.py`: handler `RequestValidationError` → 422 `VALIDATION_ERROR`; `include_router(auth.router)`.
- [ ] `conftest.py`: fixtures `user` (via `create_user`) e `auth_client` (via `create_session`, com `client.headers["Authorization"] = f"Bearer {token}"`). Manter `client` sem header para os testes de 401.
- [ ] Testes api primeiro:
  - `test_register_returns_201_with_token_and_lowercase_username`, `test_register_duplicate_409`, `test_register_invalid_username_422`, `test_register_invalid_password_422`, `test_register_malformed_body_422_error_shape`
  - `test_login_ok`, `test_login_wrong_password_401`, `test_login_unknown_user_401`
  - `test_me_requires_auth`, `test_me_ok`, `test_logout_invalidates_token` (depois do logout, `me` → 401), `test_expired_session_401`, `test_malformed_authorization_header_401`
- [ ] Rodar → FAIL → implementar → PASS.

### Task B5.4: proteger as rotas existentes

**Files:**
- Modify: `backend/app/routers/financial_records.py`, `backend/app/routers/voice_records.py`, `backend/app/services/voice_record_service.py`, `backend/app/repositories/financial_record_repository.py`, `backend/tests/support/fakes.py`
- Test: os existentes em `tests/api/*`, `tests/db/test_financial_record_repository.py`, `tests/unit/test_voice_record_service.py`

- [ ] Testes primeiro: `test_list_requires_auth_401`; `test_list_only_own_records` (dois usuários); `test_voice_requires_auth_401_without_debug` (com `APP_ENV=development` via monkeypatch, como em `test_voice_records_debug.py`); `test_voice_record_saved_with_user_id`.
- [ ] `voice_records.py`: `user: User = Depends(get_current_user)` como **primeiro** parâmetro de `create_voice_record`. O FastAPI resolve dependências na ordem declarada, mas `File(...)` é parseado antes; o teste `test_voice_requires_auth_401_without_debug` sem arquivo garante 401 e não 400. Se não der, mover o auth para `dependencies=[...]` do router e repassar o user via `request.state`. Registrar a escolha no relato.
- [ ] `VoiceRecordService.register(audio, filename, mime, session, user_id)` → `repository.create(..., user_id=user_id)`.
- [ ] Repository: `list_records(user_id, ...)` e `count_records(user_id, ...)` filtram por dono.
- [ ] Migrar todos os testes api existentes para `auth_client`.
- [ ] Suíte padrão verde.

---

## B6: período, summary, edição, exclusão, categorias (BACKEND, Sonnet)

Spec: §4.2, §4.3.

### Task B6.1: regra pura do total editado

**Files:** Modify: `backend/app/services/record_rules.py`; Test: `backend/tests/unit/test_record_rules.py`

- [ ] Testes: `test_compute_edited_total_rounds_half_up` (`Decimal("3")` × `Decimal("5.555")` não entra, porque o schema já quantiza o preço; usar `1.5 × 3.33 = 5.00`, o que dá `4.995` → `5.00`); `test_compute_edited_total_rejects_below_one_cent` (`0.001 × 0.01`).
- [ ] Mais um teste: `test_compute_edited_total_rejects_above_column_limit` (`999999999.999 × 9999999999.99`).
- [ ] `def compute_edited_total(quantity: Decimal, unit_price: Decimal) -> Decimal`, que levanta `ValueError` se o resultado for < 0.01 ou > 999999999999.99.

### Task B6.2: repository

**Files:** Modify: `backend/app/repositories/financial_record_repository.py`; Test: `backend/tests/db/test_financial_record_repository.py`

- [ ] Testes db: `test_list_filters_by_period_half_open` (registro em `start` entra, em `end` não); `test_summarize_groups_expenses_only_sorted`; `test_summarize_empty_period_zero_totals`; `test_get_for_user_other_user_returns_none`; `test_update_and_delete`.
- [ ] Assinaturas:

```python
async def list_records(self, user_id, limit, offset, query=None, start=None, end=None) -> list[FinancialRecord]
async def get_for_user(self, user_id, record_id) -> FinancialRecord | None
async def update(self, record: FinancialRecord, changes: dict) -> FinancialRecord
async def delete(self, record: FinancialRecord) -> None
async def summarize(self, user_id, start, end) -> tuple[Decimal, Decimal, list[tuple[str, Decimal]]]
```

### Task B6.3: schemas e rotas

**Files:**
- Modify: `backend/app/schemas/financial_record.py`, `backend/app/routers/financial_records.py`, `backend/app/main.py`
- Create: `backend/app/schemas/category.py`, `backend/app/routers/categories.py`
- Test: `backend/tests/api/test_financial_records_api.py`, `backend/tests/api/test_categories_api.py`

- [ ] `FinancialRecordUpdate`: campos opcionais; `quantity: Decimal | None = Field(gt=0, max_digits=12, decimal_places=3)`, `unit_price: Decimal | None = Field(gt=0, max_digits=12, decimal_places=2)`, `item: str | None` (strip, 1–120), `type: Literal["income","expense"] | None`, `category: str | None`, `created_at: AwareDatetime | None`.
- [ ] `FinancialRecordUpdate`: validator rejeita `null` explícito; o merge usa `model_dump(exclude_unset=True)`.
- [ ] `start`/`end` como `AwareDatetime | None` no `Query`; dependência `get_period` (um sem o outro, ou `end <= start` → `AppError("VALIDATION_ERROR", "Dados inválidos.", 422)`), com uma variante de parâmetros obrigatórios para o summary.
- [ ] Testes api primeiro: `test_list_with_period`; `test_period_naive_datetime_422`; `test_patch_explicit_null_422`; `test_patch_invalid_type_422`; `test_list_period_requires_both_422`; `test_summary_shape_and_values`; `test_summary_requires_auth_401`; `test_patch_recomputes_total`; `test_patch_category_type_mismatch_422`; `test_patch_empty_item_422`; `test_patch_zero_quantity_422`; `test_patch_naive_created_at_422`; `test_patch_other_user_404`; `test_patch_invalid_uuid_422`; `test_delete_204_then_404`; `test_delete_other_user_404`; `test_categories_public_lists_all_24`.
- [ ] Suíte padrão verde. Relatar contagem de testes e código de saída.

---

## F6: auth no app (FRONTEND, Opus)

Spec: §6.1, §6.2. Antes de usar a API Expo, ler https://docs.expo.dev/versions/v58.0.0/ (AsyncStorage). Estilo da turma (CLAUDE.md, Convenções/Frontend).

### Task F6.1: dependências
- [ ] `npx expo install @react-native-async-storage/async-storage react-native-svg` (o svg é instalado já aqui para um único rebuild do volume).
- [ ] Pedir ao Orquestrador para recriar o volume `frontend_node_modules` e rebuild.

### Task F6.2: storage e api
**Files:** Create: `frontend/src/services/authStorage.ts`, `frontend/src/services/authService.ts`, `frontend/src/types/Auth.ts`; Modify: `frontend/src/services/api.ts`; Test: `authStorage.test.ts`, `authService.test.ts`, `api.test.ts`
- [ ] Testes: `api` envia `Authorization: Bearer t` em `request` e em `uploadFormData` (usar `support/fakeXmlHttpRequest.ts`), preservando os headers do chamador; 401 com token chama o handler; 401 sem token não chama; login/register com token setado não mandam Bearer nem chamam o handler; `requestJson` manda `Content-Type: application/json` e o body serializado; 204 resolve `undefined`. `authStorage` salva, lê e limpa (mock oficial do AsyncStorage). `authService.login` faz POST com o body certo.
- [ ] Tipos: `AuthUser = { id: string; username: string }`, `AuthResponse = { token: string; user: AuthUser }`.

### Task F6.3: contexto e rotas
**Files:** Create: `frontend/src/contexts/AuthContext.tsx`, `frontend/src/screens/LoginScreen.tsx`, `frontend/src/screens/RegisterScreen.tsx`, `frontend/src/components/ConfirmDialog.tsx`; Modify: `frontend/App.tsx`, `frontend/src/routes/StackRoutes.tsx`, `frontend/src/types/navigation.ts`, `frontend/src/screens/HomeScreen.tsx`; Test: `LoginScreen.test.tsx`, `RegisterScreen.test.tsx`, `AuthContext.test.tsx`, `HomeScreen.test.tsx` (ajustar)
- [ ] Testes: Login mostra o erro do backend; o botão desabilita durante o envio; Register com senhas diferentes não chama o service; AuthContext com token salvo e `getMe` 401 limpa o token; Home mostra "Olá, {username}" e sair abre o `ConfirmDialog`.
- [ ] Implementar conforme a §6.2. Gate `checks` verde.

## F7: período, resumo e pizza (FRONTEND, Sonnet)

Spec: §6.3.

### Task F7.1: util de período (puro)
**Files:** Create: `frontend/src/utils/period.ts`; Test: `period.test.ts`
- [ ] Testes com datas fixas (`new Date(2026, 11, 2)`): semana de quarta 02/12/2026 = seg 30/11 00:00 a seg 07/12 00:00; domingo 06/12 pertence à mesma semana; mês dez/2026 = 01/12 a 01/01/2027; ano 2026; `shiftPeriod` mês -1 a partir de 31/03 cai em fevereiro (usar o dia 1 como âncora); rótulos da §6.3; `isCurrentOrFuturePeriod`.

### Task F7.2: service e tipos
**Files:** Modify: `frontend/src/services/recordService.ts`, `frontend/src/types/FinancialRecord.ts`; Test: `recordService.test.ts`
- [ ] Testes: `getRecords` com `start`/`end` monta a query com `toISOString()`; `getSummary`; `getCategories`.

### Task F7.3: componentes e tela
**Files:** Create: `frontend/src/components/PeriodSelector.tsx`, `PieChart.tsx`, `CategoryLegend.tsx`, `PeriodSummary.tsx`; Modify: `frontend/src/screens/HistoryScreen.tsx`, `frontend/src/constants/categoryStyles.ts`; Test: `PieChart.test.tsx`, `PeriodSelector.test.tsx`, `HistoryScreen.test.tsx` (novo)
- [ ] Testes: PieChart com 0 / 1 / N fatias; PeriodSelector chama `onChange` e desabilita ›; HistoryScreen chama `getRecords` e `getSummary` com o mesmo `start`/`end` e mostra "Sem gastos neste período" com o summary vazio.
- [ ] Cores únicas para as 17 categorias de despesa (§6.3).
- [ ] Header da `FlatList` como elemento JSX, nunca componente inline; a `FlatList` fica sempre montada, com loading e erro no `ListEmptyComponent` (§6.3). Teste: digitar na busca não desmonta o `TextInput`.
- [ ] Gate `checks` verde.

## F8: edição e exclusão (FRONTEND, Sonnet)

Spec: §6.4.

### Task F8.1: utils do formulário
**Files:** Create: `frontend/src/utils/recordForm.ts`; Test: `recordForm.test.ts`
- [ ] `parseDecimalInput` ("5,50" → "5.50"; "abc", "0" e "" → null; limite de casas por parâmetro), `parseDateInput` ("31/02/2026" → null), `formatDateInput`.

### Task F8.2: service
- [ ] `updateRecord(id, payload)` (PATCH, JSON) e `deleteRecord(id)` (DELETE, 204), testados em `recordService.test.ts`.

### Task F8.3: modal e integração
**Files:** Create: `frontend/src/components/EditRecordModal.tsx`; Modify: `frontend/src/components/RecordCard.tsx`, `frontend/src/screens/HistoryScreen.tsx`; Test: `EditRecordModal.test.tsx`, `RecordCard.test.tsx` (onPress)
- [ ] Testes: trocar o tipo reseta a categoria; a lista de chips filtra pelo tipo; data inválida bloqueia o salvar; salvar envia o payload com ponto decimal e o `created_at` original quando a data não mudou; excluir pede confirmação antes de chamar `deleteRecord`; o erro do backend aparece no modal.
- [ ] Gate `checks` verde.

---

## O3: E2E rodada 2 (Orquestrador + QA E2E)

Pré-condições e cenários 10–21 na spec §10. Antes de aplicar a migration no banco dev, o Orquestrador confirma com o usuário que os registros atuais podem ser apagados. O usuário de teste `qa_e2e` é criado via `POST /api/auth/register`; a senha fica fora de notes e logs.

## Status do plano (atualiza a tabela da seção 13)

| Etapa | Status |
|---|---|
| O1, B0, B1, B2, B2.1, F1, F1b, F2, F3, B3, F5 | feitas (B3/F5 conforme o código atual) |
| E2E rodada 1 (O2) | cenários 1–8 aprovados; 9 pendente (agora executado logado) |
| B4, B5, B6 | despachadas em 2026-12-02 (BACKEND) |
| F6, F7, F8 | despachadas em 2026-12-02 (FRONTEND) |
| O3 E2E rodada 2 | aguarda B6 + F8 |
| F4 APK | só no final |

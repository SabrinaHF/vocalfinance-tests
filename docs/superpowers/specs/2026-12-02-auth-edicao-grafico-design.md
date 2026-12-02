# Spec: Auth, Edição, Gráfico e Período (fase 2 do Vocal Finance)

Data: 2026-12-02. Autor: Arquiteto. Status: aprovada pelo usuário (Thiago).
Plano de execução: `docs/superpowers/plans/2026-12-02-auth-edicao-grafico.md`.
Note Maestri espelho: `spec-auth-edicao-grafico`.

Fonte de verdade anterior: o código atual mais o `CLAUDE.md` e o `AGENTS.md`. A note `spec-mvp` citada no `CLAUDE.md` não existe neste workspace. Esta spec cobre só a fase 2; o que ela não muda continua como está no código.

## 1. Escopo

| # | Demanda | Decisão do usuário |
|---|---|---|
| A | Login e cadastro com username + senha, sem e-mail nem OAuth, sem recuperar nem trocar senha | Token opaco no banco; senha com `hashlib.scrypt`; sessão persistida no app via AsyncStorage |
| A' | Registros existentes sem dono | **Apagar na migration** (destrutivo, autorizado pelo usuário) |
| B | Editar registro no Histórico | Campos: item, tipo (gasto/receita), categoria, quantidade, preço unitário e data. Abre em **modal** ao tocar no card. **Excluir** com confirmação |
| C | Pizza de gastos por categoria no Histórico | Só despesas. Resumo do período com Gastos, Receitas e Saldo |
| D | Período | Abas Semana, Mês e Ano no calendário, com setas ‹ › para navegar. Filtra **gráfico, resumo e lista**; a busca atua dentro do período |
| — | Logout | Ícone no topo da Início, com confirmação |

Fora de escopo: recuperar ou trocar senha, e-mail, OAuth, rate limit de login, excluir conta, paginação infinita no Histórico, gráfico de receitas, orçamento.

## 2. Premissas

1. A semana vai de segunda a domingo. Os limites do período são calculados **no fuso do aparelho** e enviados ao backend como instantes ISO 8601 em UTC. O backend não conhece fuso.
2. O username é normalizado com `strip().lower()` e precisa casar `^[a-z0-9_.]{3,30}$`. A senha tem de 6 a 128 caracteres e não é normalizada.
3. Cadastro já loga: devolve o token igual ao login.
4. `created_at` passa a significar "data do registro" e é editável. Não se cria coluna nova.
5. Na edição a categoria precisa ser do tipo escolhido. A reconciliação automática (`reconcile_type_category`) continua só no pipeline de voz.
6. A lista do Histórico busca até `limit=100` itens do período, sem paginação, como hoje (hoje é 50). Resumo e gráfico são agregados **no servidor**, então ficam corretos mesmo com mais de 100 registros.
7. A categoria nova no PATCH é validada contra a lista fixa em `backend/app/services/categories.py`.

## 3. Modelo de dados

### 3.1 `users` (nova)

| coluna | tipo | regra |
|---|---|---|
| id | UUID PK | `server_default gen_random_uuid()`, `default uuid4` no ORM |
| username | String(30) NOT NULL | constraint `uq_users_username` UNIQUE; sempre minúsculo |
| password_hash | Text NOT NULL | formato `scrypt$16384$8$1$<salt_b64>$<hash_b64>` |
| created_at | timestamptz NOT NULL | `server_default now()` |

### 3.2 `user_sessions` (nova)

| coluna | tipo | regra |
|---|---|---|
| id | UUID PK | igual a `users.id` |
| user_id | UUID NOT NULL | FK `fk_user_sessions_user_id` → `users.id` ON DELETE CASCADE; índice `ix_user_sessions_user_id` |
| token_hash | CHAR(64) NOT NULL | sha256 hex do token; constraint `uq_user_sessions_token_hash` UNIQUE |
| created_at | timestamptz NOT NULL | `server_default now()` |
| expires_at | timestamptz NOT NULL | o service calcula `now = datetime.now(timezone.utc)` e grava `created_at = now` e `expires_at = now + 30 dias` |

O token puro **nunca** é gravado. Só o cliente o conhece.

### 3.3 `financial_records` (alterada)

- Nova coluna `user_id UUID NOT NULL`, FK `fk_financial_records_user_id` → `users.id` ON DELETE CASCADE.
- Novo índice `ix_financial_records_user_id_created_at` em `(user_id, created_at DESC)`.
- O índice `ix_financial_records_created_at` continua.
- No ORM (`app/models/financial_record.py`): `user_id: Mapped[uuid.UUID]` com `ForeignKey("users.id", ondelete="CASCADE")`. Os modelos novos ficam em `app/models/user.py` e `app/models/user_session.py`, herdam do **mesmo** `Base` (o `conftest` usa `Base.metadata.create_all`) e são exportados em `app/models/__init__.py`.

### 3.4 Migration `0002_add_users_and_ownership.py` (RISCO: Opus + Postgres real)

`revision = "0002"`, `down_revision = "0001"`. Cada passo é guardado pelo `sa.inspect(bind)`, no padrão da `0001`.

upgrade:
1. Se `users` não existe, cria a tabela com a constraint unique.
2. Se `user_sessions` não existe, cria a tabela com FK, unique e índice. Se já existe, cria só o que faltar (índice).
3. Se `financial_records` **não existe**, retorna sem erro.
4. Se a coluna `user_id` não existe, adiciona **nullable**.
5. `DELETE FROM financial_records WHERE user_id IS NULL` (**destrutivo**, autorizado pelo usuário).
6. `ALTER TABLE financial_records ALTER COLUMN user_id SET NOT NULL`, sem condição (no Postgres é no-op se a coluna já for NOT NULL).

O `sa.inspect(bind)` guarda cache: depois de cada DDL, criar um inspector novo antes de reinspecionar colunas, FKs ou índices.
7. Se a FK `fk_financial_records_user_id` não existe, cria (`inspector.get_foreign_keys`).
8. Se o índice `ix_financial_records_user_id_created_at` não existe, cria `[user_id, created_at DESC]`.

downgrade (também destrutivo, apaga usuários e sessões): remove índice, FK e coluna `user_id` se existirem, depois `user_sessions` e `users` se existirem. **Não** restaura registros apagados.

Validação obrigatória (AGENTS.md §5), antes de a etapa contar como pronta:
- `pytest -m migrations` com os cenários da §9.3, em Postgres real.
- O banco de desenvolvimento só recebe `alembic upgrade head` depois que o **Orquestrador confirmar com o usuário** que os registros atuais podem ser apagados.

## 4. Contratos de API

Formato de erro, sempre: `{"error":{"code":"...","message":"..."}}`. Dinheiro vai como string decimal com 2 casas; quantidade como string normalizada (já é assim hoje).

### 4.0 Mudanças transversais

- **Handler de validação:** em `app/main.py`, `RequestValidationError` devolve **422** `{"error":{"code":"VALIDATION_ERROR","message":"Dados inválidos."}}`. Os testes atuais só olham o status 422, então não quebram.
- **Autenticação:** header `Authorization: Bearer <token>`. Header ausente, mal formado, token desconhecido ou expirado → **401** `{"error":{"code":"UNAUTHORIZED","message":"Sessão expirada. Entre novamente."}}`. Uma dependência FastAPI `get_current_user` (em `app/core/auth.py`) devolve o `User`.
- **Rotas públicas:** `GET /health`, `GET /api/categories`, `POST /api/auth/register` e `POST /api/auth/login`. **Todas as outras exigem auth.**
- Registro de outro usuário ou id inexistente → **404** `{"error":{"code":"RECORD_NOT_FOUND","message":"Registro não encontrado."}}`. Não se usa 403, para não revelar se o id existe.

### 4.1 Auth

`POST /api/auth/register`
```json
{"username": "Thiago_1", "password": "segredo123"}
```
201:
```json
{"token": "<token opaco>", "user": {"id": "uuid", "username": "thiago_1"}}
```
Erros: 409 `USERNAME_TAKEN` "Esse nome de usuário já existe."; 422 `INVALID_USERNAME` "Use de 3 a 30 letras minúsculas, números, _ ou ."; 422 `INVALID_PASSWORD` "A senha precisa ter de 6 a 128 caracteres."; 422 `VALIDATION_ERROR` para body malformado.

`POST /api/auth/login`, mesmo body. 200, mesmo shape do 201. Erro: 401 `INVALID_CREDENTIALS` "Usuário ou senha incorretos.". É a mesma resposta para usuário inexistente e senha errada; com usuário inexistente, o service roda o scrypt contra um hash fixo para igualar o tempo.

`POST /api/auth/logout` (auth): apaga a sessão do token. 204 sem corpo.

`GET /api/auth/me` (auth): 200 `{"id":"uuid","username":"thiago_1"}`.

Implementação:
- Token: `secrets.token_urlsafe(32)`. Grava `hashlib.sha256(token.encode()).hexdigest()`.
- Senha: `hashlib.scrypt(password.encode(), salt=os.urandom(16), n=16384, r=8, p=1, dklen=64)`. Verificação com `hmac.compare_digest`.
- Funções puras em `app/services/password_hasher.py` (`hash_password`, `verify_password`) e `app/services/auth_rules.py` (`normalize_username`, `validate_username`, `validate_password`, `hash_token`). Orquestração em `app/services/auth_service.py`. Persistência em `app/repositories/user_repository.py` e `app/repositories/session_repository.py`. Rotas em `app/routers/auth.py`.
- Cadastro concorrente com o mesmo username: no `IntegrityError` da unique, fazer `await session.rollback()` e então levantar 409 `USERNAME_TAKEN`.
- `AuthRequest` tem só `username: str` e `password: str`, **sem** `min_length` ou `pattern`. As regras ficam em `auth_rules` para que saiam `INVALID_USERNAME`/`INVALID_PASSWORD`, e não `VALIDATION_ERROR`.
- Sessão válida é buscada no SQL: `WHERE token_hash = :h AND expires_at > now()` (`SessionRepository.find_valid_user(token_hash)`).

### 4.2 Categorias (pública)

`GET /api/categories` → 200 com a lista `CATEGORIES` de `categories.py`, na mesma ordem:
```json
{"items": [{"code": "food", "label": "Alimentação", "type": "expense"}]}
```

### 4.3 Registros financeiros (todos com auth, sempre filtrados por `user_id` do usuário logado)

`GET /api/financial-records?limit&offset&q&start&end`
- Os parâmetros atuais continuam. `limit` vai de 1 a 100.
- `start` e `end` são datetimes ISO 8601 com fuso, opcionais, mas **os dois juntos**. Só um deles, ou `end <= start` → 422 `VALIDATION_ERROR`. Filtro: `start <= created_at < end`.
- Os dois são declarados como `AwareDatetime | None` no `Query`, então sem fuso → 422. A regra "os dois juntos e `end > start`" fica numa dependência `get_period` em `app/routers/financial_records.py`, que levanta `AppError("VALIDATION_ERROR", "Dados inválidos.", 422)`. O `/summary` usa uma variante com os dois obrigatórios.
- Resposta igual à de hoje (`FinancialRecordList`).

`GET /api/financial-records/summary?start&end`, os dois obrigatórios, mesmas regras.
200:
```json
{
  "start": "2026-11-30T03:00:00Z",
  "end": "2026-12-07T03:00:00Z",
  "expense_total": "200.00",
  "income_total": "50.00",
  "balance": "-150.00",
  "expense_by_category": [
    {"category": "food", "category_label": "Alimentação", "total": "120.00"},
    {"category": "transport", "category_label": "Transporte", "total": "80.00"}
  ]
}
```
- `expense_by_category` traz só `type='expense'` e vem em ordem de `total` decrescente; no empate, por `category` crescente. Período sem gasto → `[]` e totais `"0.00"`.
- `balance = income_total - expense_total`, em Decimal.
- A agregação é feita em SQL (`SUM ... GROUP BY`) no repository.

`PATCH /api/financial-records/{record_id}`, body com todos os campos opcionais (o front manda todos):
```json
{
  "item": "Café",
  "type": "expense",
  "category": "food",
  "quantity": "3",
  "unit_price": "5.50",
  "created_at": "2026-12-01T15:00:00Z"
}
```
Regras, aplicadas sobre o estado atual do registro mesclado com o body:
- O merge usa `model_dump(exclude_unset=True)`. `null` explícito em qualquer campo → 422 `VALIDATION_ERROR` (validator no `FinancialRecordUpdate`).
- `item`: `strip()`, de 1 a 120 caracteres. Fora disso → 422 `VALIDATION_ERROR`.
- `type` é `Literal["income","expense"]`, então um valor inválido (ex.: "foo") → 422 `VALIDATION_ERROR`. `category` precisa existir e ser do `type` resultante; senão → 422 `CATEGORY_TYPE_MISMATCH` "Categoria não combina com o tipo.". A `category` é `str` comum, checada no service.
- `quantity` > 0, até 3 casas, no máximo `999999999.999`. `unit_price` > 0, até 2 casas, no máximo `9999999999.99`. Fora disso → 422 `VALIDATION_ERROR`.
- `total = (quantity × unit_price).quantize(0.01, ROUND_HALF_UP)`, sempre recalculado pelo backend (função pura nova `compute_edited_total` em `record_rules.py`). `total < 0.01` ou `total > 999999999999.99` (limite de `Numeric(14,2)`) → 422 `VALIDATION_ERROR`.
- `created_at` é `AwareDatetime`; sem fuso → 422 `VALIDATION_ERROR`.
- `transcript` e `normalized_text` não mudam.
- 200 com `FinancialRecordOut`. Id de outro usuário ou inexistente → 404 `RECORD_NOT_FOUND`. `record_id` que não é UUID → 422 `VALIDATION_ERROR`.

`DELETE /api/financial-records/{record_id}` → 204, ou 404 `RECORD_NOT_FOUND`.

### 4.4 Voz

`POST /api/voice-records` passa a exigir auth. A dependência de auth roda **antes** da validação do áudio, então a requisição sem token recebe 401 mesmo sem arquivo, e o 401 **não** tem chave `debug`. O registro criado grava `user_id`. O resto do pipeline e o DEV TOOLS não mudam: o `VoiceRecordService.register` ganha o parâmetro `user_id` e o repassa a `FinancialRecordRepository.create`.

## 5. Backend: arquivos

Novos:
- `app/models/user.py`, `app/models/user_session.py`
- `app/schemas/auth.py` (`AuthRequest`, `UserOut`, `AuthResponse`), `app/schemas/category.py`, `app/schemas/financial_record.py` (adiciona `FinancialRecordUpdate`, `CategoryTotal`, `FinancialSummary`)
- `app/services/password_hasher.py`, `app/services/auth_rules.py`, `app/services/auth_service.py`
- `app/repositories/user_repository.py`, `app/repositories/session_repository.py`
- `app/core/auth.py` (`get_current_user`)
- `app/routers/auth.py`, `app/routers/categories.py`
- `alembic/versions/0002_add_users_and_ownership.py`

Alterados:
- `app/models/financial_record.py` e `app/models/__init__.py`
- `app/repositories/financial_record_repository.py`: `create(..., user_id)`; `list_records(user_id, limit, offset, query, start, end)`; `get_for_user(user_id, record_id)`; `update(record, **fields)`; `delete(record)`; `summarize(user_id, start, end)`. O `count_records` atual também ganha `user_id`.
- `app/routers/financial_records.py`: summary, patch e delete; `user` em todas as rotas.
- `app/routers/voice_records.py`: `user = Depends(get_current_user)` como **primeira** dependência.
- `app/services/voice_record_service.py`: `user_id`.
- `app/services/record_rules.py`: `compute_edited_total`.
- `app/main.py`: handler de validação; inclui os routers `auth` e `categories`.
- `tests/support/factories.py`: `create_user(session)` com username único; `create_session(session, user)` que devolve o token; `record_kwargs(user_id, **overrides)` e `create_record(session, user, **overrides)`, ambos exigindo dono.
- `tests/conftest.py`:
  - fixtures `user` e `auth_client` (client com o header Bearer), feitas com os helpers de `support/`;
  - **reset do schema de teste**: `create_all` não altera tabela existente e o `vocal_finance_test` atual não tem `user_id`. O `test_engine` roda `drop_all` + `create_all` **uma vez por sessão de pytest**, controlado por uma flag de módulo (o loop asyncio tem escopo de função). Nas chamadas seguintes roda só `create_all`.
- `tests/support/fakes.py`: `FakeVoiceRecordService.register(audio, filename, mime, session, user_id)`.
- Também mudam, porque usam `record_kwargs`/`register` com banco: `tests/db/test_financial_record_repository.py`, `tests/api/test_voice_records_api.py`, `tests/api/test_voice_records_debug.py` e `tests/unit/test_voice_record_service.py`.
- Assinatura fixa: `VoiceRecordService.register(audio, filename, mime, session, user_id)`, com `user_id` por último.

Nenhuma dependência nova no backend.

## 6. Frontend

### 6.1 Dependências novas
- `react-native-svg` (Expo Go: incluído; SDK 58 recomenda 15.16.0; suporta web) via `npx expo install react-native-svg`.
- `@react-native-async-storage/async-storage` (Expo Go: incluído; suporta web; recomendado 2.2.0) via `npx expo install @react-native-async-storage/async-storage`. No Jest, usar o mock oficial do pacote (`@react-native-async-storage/async-storage/jest/async-storage-mock`) via `jest.mock`.
- Depois de instalar, recriar o volume `frontend_node_modules` (CLAUDE.md). Quem faz é o Orquestrador.

### 6.2 Auth
- `src/services/authStorage.ts`: `loadToken(): Promise<string|null>`, `saveToken(token)`, `clearToken()`, com chave `vocal_finance.token`.
- `src/services/api.ts` (parte das mudanças ainda não commitadas do XHR):
  - estado de módulo `authToken` e `unauthorizedHandler`; exporta `setAuthToken(token: string | null)` e `setUnauthorizedHandler(handler: (() => void) | null)`;
  - `request` e `uploadFormData` adicionam `Authorization: Bearer <token>` quando há token;
  - chamadas a `/api/auth/login` e `/api/auth/register` **nunca** levam `Authorization` e **nunca** disparam o handler. Nas demais, 401 com token presente chama `unauthorizedHandler` e depois rejeita com `ApiError`;
  - **merge de headers:** `Authorization` se soma aos headers do chamador (`new Headers(options?.headers)`). `Content-Type` nunca é forçado pelo `api.ts`, porque o FormData do upload web precisa do boundary automático;
  - helper `requestJson<T>(path, method, body)` em `api.ts`: faz `JSON.stringify` e seta `Content-Type: application/json`. Usado em login, cadastro e PATCH. Sem ele o FastAPI responde 422;
  - `request` aceita resposta 204 sem corpo e devolve `undefined`.
  - `AuthContext` chama `setAuthToken(null)` sempre que o app cai na tela de Login.
- `src/services/authService.ts`: `register(username, password)`, `login(username, password)`, `logout()`, `getMe()`.
- `src/contexts/AuthContext.tsx`: `AuthProvider` + `useAuth()` com `{ user, isLoading, signIn(username,password), signUp(username,password), signOut() }`.
  - No mount: lê o token e, se existir, chama `setAuthToken` + `getMe()`. Falha 401 limpa o token. Falha de rede mantém o token e o usuário vai para a tela de login com a mensagem de erro de conexão; isso evita tela travada.
  - Registra `setUnauthorizedHandler(() => signOutLocal())`.
  - `signOut` chama `logout()` (ignora erro) e limpa o token local.
- `App.tsx` envolve `NavigationContainer` com `AuthProvider`.
- `src/routes/StackRoutes.tsx`: com `isLoading` mostra um `ActivityIndicator` centralizado; sem `user`, telas `Login` e `Register`; com `user`, `MainTabs`. `RootStackParamList` ganha `Login: undefined; Register: undefined`.
- `src/screens/LoginScreen.tsx` e `src/screens/RegisterScreen.tsx`: campos Usuário e Senha (`secureTextEntry`, `autoCapitalize="none"`); o Cadastro tem também "Confirmar senha", validada no cliente ("As senhas não conferem."). Botão com loading. A mensagem de erro do backend aparece na tela. Links "Criar conta" e "Já tenho conta". Validação local espelha as regras da §2 antes de enviar.
- `HomeScreen`: cabeçalho "Olá, {username}" com ícone `log-out-outline`. Tocar pede confirmação ("Sair da conta?") e chama `signOut`. A confirmação usa um componente `ConfirmDialog` (`src/components/ConfirmDialog.tsx`, baseado em `Modal`), porque `Alert.alert` com botões não funciona no react-native-web. O mesmo componente serve para excluir registro.

### 6.3 Período, resumo e gráfico
- `src/utils/period.ts`, puro e testado:
  - `type PeriodKind = "week" | "month" | "year"`
  - `getPeriodRange(kind, reference: Date): { start: Date; end: Date }`, com início e fim exclusivo no horário local. Semana começa na segunda às 00:00.
  - `shiftPeriod(kind, reference, delta: number): Date`
  - `isCurrentOrFuturePeriod(kind, reference, now): boolean`, que desabilita a seta ›
  - `formatPeriodLabel(kind, reference): string`, com nomes de mês em pt-BR num array próprio (sem `Intl`). Exemplos: semana "30/11 – 06/12/2026" (se cruzar o ano, "29/12/2025 – 04/01/2026"); mês "dezembro de 2026"; ano "2026".
- `src/services/recordService.ts`: `getRecords({ q, limit, offset, start, end })` com `start`/`end` como `Date` serializados em `toISOString()`; `getSummary(start, end)`; `updateRecord(id, payload)`; `deleteRecord(id)`; `getCategories()`.
- Tipos em `src/types/FinancialRecord.ts`: `FinancialSummary`, `CategoryTotal`, `FinancialRecordUpdate`, `Category`.
- `src/components/PeriodSelector.tsx`: abas Semana/Mês/Ano e linha `‹ rótulo ›`.
- `src/components/PieChart.tsx`: `react-native-svg` (`Svg`, `Path`, `Circle`); recebe `slices: { key, value, color }[]`. Arco por fatia; com uma única fatia (100%), desenha `Circle`. Total 0 não renderiza o gráfico.
- `src/components/CategoryLegend.tsx`: cor, rótulo, valor (`formatCurrency`) e percentual com uma casa decimal.
- `src/components/PeriodSummary.tsx`: Gastos, Receitas e Saldo. Substitui o card "Gastos recentes".
- `src/constants/categoryStyles.ts`: dar cor **única** a cada categoria de despesa para as fatias não se confundirem. Hoje `food` e `utilities` usam `#F7B11A`; `housing` e `shopping` usam `#04C7D2`; `clothing` e `gifts_donations` usam `#F472B6`. Ícones não mudam.
- `HistoryScreen`: estado `periodKind` (default `"month"`) e `reference` (default hoje). Recarrega a lista e o summary juntos (`Promise.all`) ao focar, ao mudar período ou referência e ao buscar. Ordem visual: título → PeriodSelector → PeriodSummary → PieChart + legenda (ou EmptyState "Sem gastos neste período") → busca → lista. Como a tela vai rolar, usar `FlatList` com `ListHeaderComponent` para não aninhar ScrollView.
  - Passar o header como **elemento JSX** (ou `useMemo`), nunca como componente inline `() => ...`: componente inline remonta o header e o `TextInput` da busca perde o foco a cada tecla.
  - A `FlatList` fica **sempre montada**. Loading e erro aparecem no `ListEmptyComponent` (ou logo abaixo do header), para o seletor, o resumo e a busca não sumirem durante o carregamento.

### 6.4 Edição
- `RecordCard` ganha `onPress?: () => void` opcional (envolve num `Pressable` só se vier; a Home não muda).
- `src/components/EditRecordModal.tsx` (`Modal` RN): props `record`, `categories`, `visible`, `onClose`, `onSaved(record)`, `onDeleted(id)`.
  - Toggle Gasto/Receita; trocar o tipo põe a categoria em `other_expense`/`other_income`.
  - Chips de categoria filtrados pelo tipo, com labels de `GET /api/categories`, que o HistoryScreen carrega uma vez e guarda em memória.
  - Campos: Item, Quantidade, Preço unitário (aceita vírgula e envia com ponto) e Data (`DD/MM/AAAA`). Mostra "Total: R$ X" calculado só para exibir; o backend é a autoridade.
  - Data: se o texto não mudou, envia o `created_at` original. Se mudou, envia `new Date(ano, mês-1, dia, 12, 0, 0).toISOString()`. Datas inválidas (31/02, formato errado) → "Data inválida.".
  - Salvar → `updateRecord`. Excluir → `ConfirmDialog` "Excluir este registro?" → `deleteRecord`. Os dois mostram loading e erro.
  - `onSaved`/`onDeleted` fazem o HistoryScreen recarregar lista e summary, porque o registro pode ter saído do período.
- Utils puros e testados em `src/utils/recordForm.ts`: `parseDecimalInput("5,50") → "5.50" | null`, `parseDateInput("01/12/2026") → Date | null`, `formatDateInput(Date) → "01/12/2026"`.

## 7. DEV TOOLS
Sem mudança de contrato. O `DevPanel` só vê respostas autenticadas. Um 401 no voice não traz `debug` e o front desloga.

## 8. Segurança
- Token puro só no cliente (AsyncStorage) e no header. No banco fica só o sha256. Nada de token ou senha em log, debug, teste fixo ou note.
- `password_hash` nunca sai em resposta (allowlist em `UserOut`).
- Ownership em **todas** as queries de registro (`WHERE user_id = :user_id`). Nunca buscar por id e conferir depois.
- Sem rate limit no login: risco aceito para projeto acadêmico e registrado.

## 9. Testes

### 9.1 Backend (suíte padrão, nenhum teste chama OpenAI/DeepSeek)
- unit: `password_hasher` (hash e verify, salt diferente por hash, senha errada); `auth_rules` (normalização, limites do regex, tamanho da senha, `hash_token` determinístico); `compute_edited_total` (arredondamento, total < 0.01 e > 999999999999.99 rejeitados).
- api extra: PATCH com `null` explícito → 422; PATCH com `type="foo"` → 422 `VALIDATION_ERROR`; `start`/`end` sem fuso → 422.
- db: `user_repository` (unique username); `session_repository` (busca por hash, expirada ignorada, delete); `financial_record_repository` (filtro por user, por período `[start,end)` nas bordas, `summarize` só com despesas, ordem, `get_for_user` de outro user → None).
- api: auth (201, 409, 422 de username e senha, login 200/401, logout invalida o token, `me`); 401 em cada rota protegida sem token e com token expirado; isolamento (user B recebe 404 no PATCH/DELETE do registro de A, e a lista/summary de B não mostra o de A); PATCH (sucesso recalcula total, `CATEGORY_TYPE_MISMATCH`, item vazio, quantidade 0); DELETE 204/404; summary 422 sem `end`; categories público; voice sem token → 401 sem `debug`; os testes atuais adaptados ao `auth_client`.

### 9.2 Frontend (Jest)
- `api.ts`: o merge de headers preserva os do chamador; `requestJson` seta `Content-Type: application/json`; login/cadastro não levam Bearer nem disparam o handler mesmo com token setado.
- `period.ts` (semana começando na segunda, virada de mês e de ano, `shiftPeriod`, rótulos, seta futura); `recordForm.ts`; `authStorage` com o mock de AsyncStorage; `api.ts` (header Bearer, 401 chama o handler, 204); `recordService` (query string com start/end; PATCH/DELETE); `LoginScreen` (erro do backend visível, botão em loading); `EditRecordModal` (trocar o tipo reseta a categoria, data inválida, salvar envia o payload certo); `PieChart` (0 fatias não renderiza; 1 fatia usa Circle).

### 9.3 Migration (`pytest -m migrations`, Postgres real, `TEST_MIGRATION_DATABASE_URL`)

Os cenários entram em `tests/migrations/test_migrations.py`. O harness de criar e derrubar banco descartável sai de lá para `tests/support/migrations.py`. O teste existente `test_upgrade_clean_and_reapply` muda: `downgrade -1` agora volta para a 0001, então ele confere que `users`, `user_sessions` e `financial_records.user_id` sumiram e que `financial_records` continua lá; um `downgrade base` final confere que a tabela sumiu.
1. Banco limpo: `upgrade head` cria `users`, `user_sessions`, a coluna `user_id` NOT NULL, a FK e o índice; reaplicar `upgrade head` é no-op.
2. Predecessor autêntico: upgrade até `0001`, inserir registros sem dono, upgrade até `0002` → registros apagados, coluna NOT NULL.
3. `downgrade -1` e depois `upgrade head` funcionam.
4. Guarda: com `user_id` já existente e nullable (posicionar a revisão em `0001`, adicionar a coluna manualmente e rodar a transição real), a migration completa sem erro.

## 10. Critérios de aceite (E2E, seção 15 da spec, rodada O3)

Pré-condições: `docker compose up -d --build backend frontend` com a migration aplicada (o banco dev foi limpo de registros sem dono com autorização); Expo web em http://localhost:8081. O usuário de teste `qa_e2e` com senha definida pelo Orquestrador é criado **via API** (`POST /api/auth/register` por curl), não pela UI. Exceção: o cenário 10 testa o próprio cadastro. A senha não vai para nenhuma note.

| # | Cenário | Resultado esperado |
|---|---|---|
| 10 | Abrir o app sem sessão → "Criar conta" → username novo + senha e confirmação | Entra direto na Início com "Olá, <username>". Repetir com o mesmo username mostra "Esse nome de usuário já existe." |
| 11 | Sair (ícone + confirmação) → login com senha errada → login certo com `qa_e2e` | Senha errada: "Usuário ou senha incorretos.". Login certo: Início |
| 12 | Recarregar a página (F5) logado | Continua logado, sem tela de login |
| 13 | Gravar por voz "comprei 2 cafés de 5 reais" logado | 201 e card na Início, como no cenário E2E de voz existente |
| 14 | Histórico → aba Mês | Mostra o mês atual; o resumo de Gastos inclui os R$ 10,00; a pizza tem a fatia Alimentação; a legenda mostra valor e % |
| 15 | Alternar Semana, Ano e as setas ‹ › | O rótulo muda (ex.: "novembro de 2026"); o mês passado sem registros mostra "Sem gastos neste período" e a lista vazia; › fica desabilitada no período atual |
| 16 | Tocar no card do café → mudar o item para "Café expresso", a quantidade para 3 e o preço para 6,00 → Salvar | O card mostra "Café expresso", 3 × R$ 6,00, total R$ 18,00; resumo e pizza atualizados |
| 17 | Editar → trocar para Receita → a categoria vira "Outras receitas" → Salvar | O card fica verde (+); o valor sai da pizza e entra em Receitas no resumo |
| 18 | Editar → Data para o dia 1 do mês anterior → Salvar | O registro some do mês atual; navegar ‹ para o mês anterior mostra o registro |
| 19 | Editar → Excluir → confirmar | O registro some da lista e do resumo |
| 20 | Isolamento: criar o usuário `qa_e2e_b` via API, logar nele | Histórico vazio; não aparece nenhum registro do `qa_e2e` |
| 21 | Com DEV TOOLS ligado (`APP_ENV=development`), gravar por voz logado | O DevPanel continua aparecendo como antes |

Na API, sem UI, o QA também confere com curl: `GET /api/financial-records` sem header → 401 `UNAUTHORIZED`; `GET /health` sem header → 200.

## 11. Riscos
- **Migration destrutiva**: apaga os registros atuais do banco dev. Aplicar só depois da confirmação do usuário pelo Orquestrador.
- O cenário E2E 9 pendente da rodada 1 agora exige login. O QA executa logado.
- As mudanças não commitadas em `api.ts`, `recordService.ts` e `voice_records.py` (upload XHR, MIME 3gp/amr) são a base. Implementadores **não** as revertem.
- Sem rate limit no login (aceito).

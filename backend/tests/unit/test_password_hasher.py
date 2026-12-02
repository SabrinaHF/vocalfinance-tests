from app.services.password_hasher import hash_password, verify_password


def test_hash_then_verify_true():
    stored = hash_password("segredo123")
    assert verify_password("segredo123", stored) is True


def test_verify_wrong_password_false():
    stored = hash_password("segredo123")
    assert verify_password("outra-senha", stored) is False


def test_same_password_different_hashes():
    first = hash_password("segredo123")
    second = hash_password("segredo123")
    assert first != second
    assert verify_password("segredo123", first) is True
    assert verify_password("segredo123", second) is True


def test_hash_format_prefix_scrypt():
    stored = hash_password("segredo123")
    assert stored.startswith("scrypt$16384$8$1$")

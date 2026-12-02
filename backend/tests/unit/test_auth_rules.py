import hashlib

from app.services.auth_rules import hash_token, is_valid_password, is_valid_username, normalize_username


def test_normalize_username_strips_and_lowercases():
    assert normalize_username("  Thiago_1  ") == "thiago_1"


def test_validate_username_limits():
    assert is_valid_username("ab") is False
    assert is_valid_username("abc") is True
    assert is_valid_username("a" * 30) is True
    assert is_valid_username("a" * 31) is False
    assert is_valid_username("com-traco") is False
    assert is_valid_username("com espaco") is False
    assert is_valid_username("THIAGO") is False


def test_validate_password_limits():
    assert is_valid_password("12345") is False
    assert is_valid_password("123456") is True
    assert is_valid_password("a" * 128) is True
    assert is_valid_password("a" * 129) is False


def test_hash_token_is_sha256_hex():
    token = "abc123"
    assert hash_token(token) == hashlib.sha256(token.encode()).hexdigest()
    assert len(hash_token(token)) == 64

import hashlib
import re

USERNAME_PATTERN = re.compile(r"^[a-z0-9_.]{3,30}$")


def normalize_username(raw: str) -> str:
    return raw.strip().lower()


def is_valid_username(username: str) -> bool:
    return bool(USERNAME_PATTERN.fullmatch(username))


def is_valid_password(password: str) -> bool:
    return 6 <= len(password) <= 128


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()

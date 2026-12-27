from datetime import timedelta
from uuid import uuid4

import jwt
import phonenumbers
import pytest

from app.core.security import (
    create_access_token,
    decode_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    normalize_phone_e164,
    verify_password,
    verify_token_hash,
)
from app.schemas.auth import RegisterRequest


def test_argon2_password_hash_and_verify():
    raw = "StrongPass123"
    hashed = hash_password(raw)
    assert hashed != raw
    assert hashed.startswith("$argon2id$")
    assert verify_password(raw, hashed) is True
    assert verify_password("WrongPass123", hashed) is False


def test_opaque_token_uniqueness_and_hashing():
    t1 = generate_opaque_token(32)
    t2 = generate_opaque_token(32)
    assert t1 != t2
    assert len(t1) >= 40
    h1 = hash_token(t1)
    assert verify_token_hash(t1, h1) is True
    assert verify_token_hash(t2, h1) is False


def test_jwt_access_token_roundtrip_and_expiry():
    uid = uuid4()
    token, expires_in = create_access_token(uid, "OWNER")
    assert expires_in > 0
    payload = decode_access_token(token)
    assert payload["sub"] == str(uid)
    assert payload["role"] == "OWNER"
    assert payload["type"] == "access"

    expired_token, _ = create_access_token(uid, "OWNER", expires_delta=timedelta(seconds=-10))
    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(expired_token)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("9876543210", "+919876543210"),
        ("+91 98765 43210", "+919876543210"),
        ("+14155552671", "+14155552671"),
    ],
)
def test_normalize_phone_e164_valid(raw: str, expected: str):
    assert normalize_phone_e164(raw) == expected


@pytest.mark.parametrize("raw", ["", "12345", "not-a-phone"])
def test_normalize_phone_e164_invalid(raw: str):
    with pytest.raises((ValueError, phonenumbers.NumberParseException)):
        normalize_phone_e164(raw)


def test_register_schema_rejects_mismatched_passwords_and_missing_terms():
    with pytest.raises(ValueError, match="Passwords do not match"):
        RegisterRequest(
            full_name="Asha Rao",
            email="asha@example.com",
            phone="9876543210",
            password="Password1",
            confirm_password="Password2",
            accepted_terms=True,
        )

    with pytest.raises(ValueError, match="accept the terms"):
        RegisterRequest(
            full_name="Asha Rao",
            email="asha@example.com",
            phone="9876543210",
            password="Password1",
            confirm_password="Password1",
            accepted_terms=False,
        )

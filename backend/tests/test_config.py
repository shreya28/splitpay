import pytest
from fastapi.testclient import TestClient

from app.config import Settings, get_settings
from app.main import app


@pytest.mark.parametrize(
    "given, expected",
    [
        ("postgres://u:p@host/db?sslmode=require", "postgresql+psycopg://u:p@host/db?sslmode=require"),
        ("postgresql://u:p@host/db", "postgresql+psycopg://u:p@host/db"),
        ("postgresql+psycopg://localhost/x", "postgresql+psycopg://localhost/x"),
    ],
)
def test_hosted_postgres_urls_use_psycopg(given, expected):
    assert Settings(database_url=given).sqlalchemy_url == expected


def _login_attempts(client, ip, n):
    return [
        client.post(
            "/api/auth/login",
            json={"email": "x@example.com", "password": "nope"},
            headers={"X-Forwarded-For": f"{ip}, 10.0.0.1"},
        ).status_code
        for _ in range(n)
    ]


def test_rate_limit_per_forwarded_ip_when_behind_proxy(monkeypatch):
    monkeypatch.setattr(get_settings(), "trust_proxy_headers", True)
    client = TestClient(app)
    assert _login_attempts(client, "203.0.113.5", 11)[-1] == 429
    # A different real client behind the same proxy is not blocked.
    assert _login_attempts(client, "198.51.100.7", 1) == [401]


def test_forwarded_header_ignored_unless_trusted(monkeypatch):
    monkeypatch.setattr(get_settings(), "trust_proxy_headers", False)
    client = TestClient(app)
    _login_attempts(client, "203.0.113.5", 10)
    # Spoofing a new X-Forwarded-For doesn't reset the limit.
    assert _login_attempts(client, "198.51.100.99", 1) == [429]

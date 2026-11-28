import os

# Point the app at the test database BEFORE it is imported. Never the real one.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://localhost/splitpay_test"
)
os.environ["JWT_SECRET"] = "test-secret-not-used-anywhere-else-0123456789"
os.environ["ENV"] = "test"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.security import auth_rate_limiter  # noqa: E402

assert "test" in str(engine.url.database), "Refusing to run tests against a non-test database."


@pytest.fixture(scope="session", autouse=True)
def _schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture(autouse=True)
def _clean_tables():
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    auth_rate_limiter.reset()
    yield


@pytest.fixture
def make_user():
    """Create a signed-in user. Each gets their own client (their own session cookie)."""
    counter = {"n": 0}

    def _make(name: str, upi_id: str | None = None) -> tuple[TestClient, dict]:
        counter["n"] += 1
        client = TestClient(app)
        r = client.post(
            "/api/auth/signup",
            json={"email": f"{name.lower()}{counter['n']}@example.com", "name": name, "password": "correct-horse-9"},
        )
        assert r.status_code == 201, r.text
        user = r.json()
        if upi_id:
            assert client.patch("/api/auth/me", json={"upi_id": upi_id}).status_code == 200
        return client, user

    return _make

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app

# Use in-memory SQLite for testing
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="function")
def db_session():
    """Create a fresh database for each test."""
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="function")
def client(db_session):
    """Create a test client with database override."""
    def override_get_db():
        try:
            yield db_session
        finally:
            pass
    
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def sample_behavior_payload():
    """Sample behavior payload for testing."""
    return {
        "user_id": "test-user-123",
        "session_id": "test-session-456",
        "typing": {
            "avg_hold": 120.5,
            "avg_flight": 180.3,
            "variance": 25.0
        },
        "mouse": {
            "speed": 2.5,
            "idle_time": 500.0,
            "clicks": 5
        },
        "device": {
            "screen_resolution": "1920x1080",
            "timezone": "America/New_York",
            "language": "en-US"
        },
        "context": {
            "url": "https://example.com",
            "timestamp": "2024-01-01T12:00:00Z"
        }
    }


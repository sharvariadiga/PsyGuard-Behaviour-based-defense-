import pytest
from datetime import datetime
from app.models import User, Session, BehaviorEvent
from app.db import Base, engine, SessionLocal


class TestUserModel:
    """Tests for User model."""
    
    def test_create_user(self, db_session):
        """Test creating a user."""
        user = User(id="test-user-1", name="Test User")
        db_session.add(user)
        db_session.commit()
        
        retrieved = db_session.query(User).filter(User.id == "test-user-1").first()
        assert retrieved is not None
        assert retrieved.id == "test-user-1"
        assert retrieved.name == "Test User"
    
    def test_user_without_name(self, db_session):
        """Test creating user without name."""
        user = User(id="test-user-2")
        db_session.add(user)
        db_session.commit()
        
        retrieved = db_session.query(User).filter(User.id == "test-user-2").first()
        assert retrieved is not None
        assert retrieved.name is None


class TestSessionModel:
    """Tests for Session model."""
    
    def test_create_session(self, db_session):
        """Test creating a session."""
        # Create user first
        user = User(id="test-user", name="Test")
        db_session.add(user)
        db_session.commit()
        
        session = Session(id="test-session", user_id="test-user")
        db_session.add(session)
        db_session.commit()
        
        retrieved = db_session.query(Session).filter(Session.id == "test-session").first()
        assert retrieved is not None
        assert retrieved.user_id == "test-user"
        assert retrieved.trust_score == 1.0
        assert isinstance(retrieved.started_at, datetime)
    
    def test_session_defaults(self, db_session):
        """Test session default values."""
        user = User(id="test-user", name="Test")
        db_session.add(user)
        db_session.commit()
        
        session = Session(id="test-session-2", user_id="test-user")
        db_session.add(session)
        db_session.commit()
        
        assert session.trust_score == 1.0
        assert session.started_at is not None
        assert session.last_seen is not None


class TestBehaviorEventModel:
    """Tests for BehaviorEvent model."""
    
    def test_create_behavior_event(self, db_session):
        """Test creating a behavior event."""
        user = User(id="test-user", name="Test")
        session = Session(id="test-session", user_id="test-user")
        db_session.add(user)
        db_session.add(session)
        db_session.commit()
        
        payload = {
            "typing": {"avg_hold": 120.5},
            "mouse": {"speed": 2.5}
        }
        
        event = BehaviorEvent(session_id="test-session", payload=payload)
        db_session.add(event)
        db_session.commit()
        
        retrieved = db_session.query(BehaviorEvent).filter(
            BehaviorEvent.session_id == "test-session"
        ).first()
        
        assert retrieved is not None
        assert retrieved.session_id == "test-session"
        assert retrieved.payload == payload
        assert isinstance(retrieved.timestamp, datetime)
    
    def test_behavior_event_json_storage(self, db_session):
        """Test that complex JSON payloads are stored correctly."""
        user = User(id="test-user", name="Test")
        session = Session(id="test-session", user_id="test-user")
        db_session.add(user)
        db_session.add(session)
        db_session.commit()
        
        complex_payload = {
            "typing": {
                "avg_hold": 120.5,
                "avg_flight": 180.3,
                "variance": 25.0
            },
            "mouse": {
                "speed": 2.5,
                "idle_time": 500.0,
                "clicks": [{"x": 100, "y": 200, "time": 1234567890}]
            },
            "device": {
                "screen": "1920x1080",
                "timezone": "America/New_York"
            }
        }
        
        event = BehaviorEvent(session_id="test-session", payload=complex_payload)
        db_session.add(event)
        db_session.commit()
        
        retrieved = db_session.query(BehaviorEvent).first()
        assert retrieved.payload == complex_payload
        assert retrieved.payload["mouse"]["clicks"][0]["x"] == 100


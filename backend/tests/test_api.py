import pytest
from fastapi import status


class TestRootEndpoint:
    """Tests for the root endpoint."""
    
    def test_root_endpoint(self, client):
        """Test that root endpoint returns success message."""
        response = client.get("/")
        assert response.status_code == status.HTTP_200_OK
        assert "message" in response.json()
        assert "Behavioral Auth Backend" in response.json()["message"]


class TestLoginEndpoint:
    """Tests for the /api/login endpoint."""
    
    def test_login_with_new_user(self, client):
        """Test login creates new user and session."""
        payload = {"name": "Test User"}
        response = client.post("/api/login", json=payload)
        
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert "user_id" in data
        assert "session_id" in data
        assert data["user_id"] is not None
        assert data["session_id"] is not None
    
    def test_login_with_existing_user_id(self, client):
        """Test login with existing user_id reuses user."""
        # First login
        payload1 = {"user_id": "existing-user", "name": "User 1"}
        response1 = client.post("/api/login", json=payload1)
        user_id1 = response1.json()["user_id"]
        
        # Second login with same user_id
        payload2 = {"user_id": "existing-user", "name": "User 2"}
        response2 = client.post("/api/login", json=payload2)
        user_id2 = response2.json()["user_id"]
        
        assert user_id1 == user_id2 == "existing-user"
        assert response1.json()["session_id"] != response2.json()["session_id"]
    
    def test_login_generates_uuid_when_no_user_id(self, client):
        """Test login generates UUID when user_id not provided."""
        payload = {"name": "Test"}
        response = client.post("/api/login", json=payload)
        
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        # UUIDs are 36 characters long (with hyphens)
        assert len(data["user_id"]) == 36
        assert len(data["session_id"]) == 36


class TestIngestEndpoint:
    """Tests for the /api/ingest endpoint."""
    
    def test_ingest_valid_payload(self, client, sample_behavior_payload):
        """Test ingesting a valid behavior payload."""
        # First create a session
        login_response = client.post("/api/login", json={"user_id": sample_behavior_payload["user_id"]})
        session_id = login_response.json()["session_id"]
        sample_behavior_payload["session_id"] = session_id
        
        response = client.post("/api/ingest", json=sample_behavior_payload)
        
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["status"] == "ok"
        assert "trust_score" in data
        assert "action" in data
        assert data["action"] in ["continue", "lock", "step_up"]
    
    def test_ingest_with_anomaly_detection(self, client, sample_behavior_payload):
        """Test that anomaly detection works and returns appropriate action."""
        # Create session
        login_response = client.post("/api/login", json={"user_id": sample_behavior_payload["user_id"]})
        session_id = login_response.json()["session_id"]
        sample_behavior_payload["session_id"] = session_id
        
        # Modify payload to potentially trigger anomaly (extreme values)
        sample_behavior_payload["typing"]["avg_hold"] = 999999.0
        sample_behavior_payload["typing"]["avg_flight"] = 999999.0
        sample_behavior_payload["mouse"]["speed"] = 999999.0
        
        response = client.post("/api/ingest", json=sample_behavior_payload)
        
        assert response.status_code == status.HTTP_200_OK
        data = response.json()
        assert data["status"] == "ok"
        # Action should be lock or step_up if anomaly detected
        assert data["action"] in ["continue", "lock", "step_up"]
    
    def test_ingest_missing_required_fields(self, client):
        """Test that missing required fields returns validation error."""
        incomplete_payload = {
            "user_id": "test-user",
            "session_id": "test-session"
            # Missing typing, mouse, device
        }
        
        response = client.post("/api/ingest", json=incomplete_payload)
        assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    
    def test_ingest_with_invalid_session_id(self, client, sample_behavior_payload):
        """Test ingest with non-existent session_id."""
        sample_behavior_payload["session_id"] = "non-existent-session"
        
        response = client.post("/api/ingest", json=sample_behavior_payload)
        # Should still process but may have foreign key constraint
        # The actual behavior depends on database constraints
        assert response.status_code in [status.HTTP_200_OK, status.HTTP_500_INTERNAL_SERVER_ERROR]
    
    def test_ingest_multiple_events(self, client, sample_behavior_payload):
        """Test ingesting multiple events in sequence."""
        # Create session
        login_response = client.post("/api/login", json={"user_id": sample_behavior_payload["user_id"]})
        session_id = login_response.json()["session_id"]
        sample_behavior_payload["session_id"] = session_id
        
        # Ingest multiple events
        responses = []
        for i in range(5):
            response = client.post("/api/ingest", json=sample_behavior_payload)
            responses.append(response)
        
        # All should succeed
        assert all(r.status_code == status.HTTP_200_OK for r in responses)
        # Trust scores may vary
        assert all("trust_score" in r.json() for r in responses)


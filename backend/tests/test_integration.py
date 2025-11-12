"""
Integration tests that test the full flow of the application.
These tests may require the backend server to be running.
"""
import pytest
from fastapi import status


class TestFullFlow:
    """Tests for complete user flows."""
    
    def test_login_and_ingest_flow(self, client, sample_behavior_payload):
        """Test the complete flow: login -> ingest multiple events."""
        # Step 1: Login
        login_response = client.post("/api/login", json={
            "user_id": sample_behavior_payload["user_id"],
            "name": "Integration Test User"
        })
        assert login_response.status_code == status.HTTP_200_OK
        login_data = login_response.json()
        session_id = login_data["session_id"]
        user_id = login_data["user_id"]
        
        # Step 2: Ingest multiple behavior events
        sample_behavior_payload["session_id"] = session_id
        sample_behavior_payload["user_id"] = user_id
        
        responses = []
        for i in range(5):
            # Slightly vary the behavior data
            sample_behavior_payload["typing"]["avg_hold"] = 120.0 + i * 5
            sample_behavior_payload["typing"]["avg_flight"] = 180.0 + i * 3
            sample_behavior_payload["mouse"]["speed"] = 2.0 + i * 0.1
            
            response = client.post("/api/ingest", json=sample_behavior_payload)
            responses.append(response)
        
        # All ingestions should succeed
        assert all(r.status_code == status.HTTP_200_OK for r in responses)
        
        # All should return trust scores and actions
        for response in responses:
            data = response.json()
            assert data["status"] == "ok"
            assert "trust_score" in data
            assert "action" in data
            assert isinstance(data["trust_score"], (int, float))
    
    def test_multiple_users_sessions(self, client):
        """Test that multiple users can have independent sessions."""
        # Create two users
        user1_response = client.post("/api/login", json={"name": "User 1"})
        user2_response = client.post("/api/login", json={"name": "User 2"})
        
        assert user1_response.status_code == status.HTTP_200_OK
        assert user2_response.status_code == status.HTTP_200_OK
        
        user1_data = user1_response.json()
        user2_data = user2_response.json()
        
        # Users should have different IDs
        assert user1_data["user_id"] != user2_data["user_id"]
        assert user1_data["session_id"] != user2_data["session_id"]
        
        # Each user can ingest events independently
        payload1 = {
            "user_id": user1_data["user_id"],
            "session_id": user1_data["session_id"],
            "typing": {"avg_hold": 100, "avg_flight": 150},
            "mouse": {"speed": 2.0, "idle_time": 400},
            "device": {"screen_resolution": "1920x1080"}
        }
        
        payload2 = {
            "user_id": user2_data["user_id"],
            "session_id": user2_data["session_id"],
            "typing": {"avg_hold": 200, "avg_flight": 300},
            "mouse": {"speed": 5.0, "idle_time": 600},
            "device": {"screen_resolution": "1920x1080"}
        }
        
        resp1 = client.post("/api/ingest", json=payload1)
        resp2 = client.post("/api/ingest", json=payload2)
        
        assert resp1.status_code == status.HTTP_200_OK
        assert resp2.status_code == status.HTTP_200_OK


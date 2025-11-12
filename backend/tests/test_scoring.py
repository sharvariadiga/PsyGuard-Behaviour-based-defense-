import pytest
import numpy as np
from app.scoring import extract_features, score_event


class TestExtractFeatures:
    """Tests for feature extraction."""
    
    def test_extract_features_normal_payload(self):
        """Test feature extraction with normal payload."""
        payload = {
            "typing": {
                "avg_hold": 120.5,
                "avg_flight": 180.3
            },
            "mouse": {
                "speed": 2.5,
                "idle_time": 500.0
            }
        }
        
        features = extract_features(payload)
        
        assert features.shape == (1, 4)
        assert features[0][0] == 120.5  # avg_hold
        assert features[0][1] == 180.3  # avg_flight
        assert features[0][2] == 2.5    # speed
        assert features[0][3] == 500.0  # idle_time
    
    def test_extract_features_missing_values(self):
        """Test feature extraction with missing values defaults to 0."""
        payload = {
            "typing": {},
            "mouse": {}
        }
        
        features = extract_features(payload)
        
        assert features.shape == (1, 4)
        assert np.all(features[0] == 0.0)
    
    def test_extract_features_partial_data(self):
        """Test feature extraction with partial data."""
        payload = {
            "typing": {
                "avg_hold": 100.0
            },
            "mouse": {
                "speed": 1.5
            }
        }
        
        features = extract_features(payload)
        
        assert features[0][0] == 100.0  # avg_hold
        assert features[0][1] == 0.0    # avg_flight (missing)
        assert features[0][2] == 1.5    # speed
        assert features[0][3] == 0.0    # idle_time (missing)
    
    def test_extract_features_string_numbers(self):
        """Test that string numbers are converted to float."""
        payload = {
            "typing": {
                "avg_hold": "120.5",
                "avg_flight": "180.3"
            },
            "mouse": {
                "speed": "2.5",
                "idle_time": "500.0"
            }
        }
        
        features = extract_features(payload)
        
        assert isinstance(features[0][0], (float, np.floating))
        assert features[0][0] == 120.5


class TestScoreEvent:
    """Tests for event scoring."""
    
    def test_score_event_normal_behavior(self):
        """Test scoring with normal behavior patterns."""
        payload = {
            "typing": {
                "avg_hold": 120.5,
                "avg_flight": 180.3
            },
            "mouse": {
                "speed": 2.5,
                "idle_time": 500.0
            }
        }
        
        result = score_event(payload)
        
        assert "score" in result
        assert "label" in result
        assert "raw_score" in result
        assert "confidence" in result
        assert result["label"] in ["normal", "anomaly", "unknown"]
        assert isinstance(result["score"], (float, np.floating))
        assert isinstance(result["raw_score"], (float, np.floating))
        assert 0 <= result["confidence"] <= 1
    
    def test_score_event_extreme_values(self):
        """Test scoring with extreme values (likely anomaly)."""
        payload = {
            "typing": {
                "avg_hold": 999999.0,
                "avg_flight": 999999.0
            },
            "mouse": {
                "speed": 999999.0,
                "idle_time": 0.0
            }
        }
        
        result = score_event(payload)
        
        assert "score" in result
        assert "label" in result
        # Extreme values might trigger anomaly detection
        assert result["label"] in ["normal", "anomaly"]
    
    def test_score_event_zero_values(self):
        """Test scoring with zero values."""
        payload = {
            "typing": {
                "avg_hold": 0.0,
                "avg_flight": 0.0
            },
            "mouse": {
                "speed": 0.0,
                "idle_time": 0.0
            }
        }
        
        result = score_event(payload)
        
        assert "score" in result
        assert "label" in result
        assert result["label"] in ["normal", "anomaly"]
    
    def test_score_event_consistency(self):
        """Test that same input produces consistent results."""
        payload = {
            "typing": {
                "avg_hold": 120.5,
                "avg_flight": 180.3
            },
            "mouse": {
                "speed": 2.5,
                "idle_time": 500.0
            }
        }
        
        result1 = score_event(payload)
        result2 = score_event(payload)
        
        # Scores should be identical for same input
        assert result1["score"] == result2["score"]
        assert result1["label"] == result2["label"]
        assert result1["raw_score"] == result2["raw_score"]
    
    def test_score_event_with_additional_fields(self):
        """Test that additional fields in payload don't break scoring."""
        payload = {
            "typing": {
                "avg_hold": 120.5,
                "avg_flight": 180.3,
                "extra_field": "ignored"
            },
            "mouse": {
                "speed": 2.5,
                "idle_time": 500.0,
                "clicks": 10
            },
            "device": {
                "screen": "1920x1080"
            },
            "context": {
                "url": "https://example.com"
            }
        }
        
        result = score_event(payload)
        
        assert "score" in result
        assert "label" in result


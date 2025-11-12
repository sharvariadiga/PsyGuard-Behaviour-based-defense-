import joblib
import numpy as np
import os
import logging
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

MODEL_DIR = os.path.join(os.path.dirname(__file__), "../models")
MODEL_PATH = os.path.join(MODEL_DIR, "behavior_model.pkl")
SCALER_PATH = os.path.join(MODEL_DIR, "scaler.pkl")

# Global model and scaler variables - loaded lazily
_model: Optional[Any] = None
_scaler: Optional[Any] = None


def _load_model():
    """Lazy load the model on first use."""
    global _model, _scaler
    if _model is not None:
        return _model
    
    if not os.path.exists(MODEL_PATH):
        logger.error(f"Model file not found at {MODEL_PATH}")
        raise FileNotFoundError(
            f"Model file not found. Please train the model first by running: python train_model.py"
        )
    
    try:
        _model = joblib.load(MODEL_PATH)
        logger.info(f"Model loaded successfully from {MODEL_PATH}")
        
        # Try to load scaler if it exists (optional)
        if os.path.exists(SCALER_PATH):
            _scaler = joblib.load(SCALER_PATH)
            logger.info(f"Scaler loaded successfully from {SCALER_PATH}")
        else:
            logger.info("No scaler found - using raw features")
        
        return _model
    except Exception as e:
        logger.error(f"Failed to load model: {str(e)}")
        raise


def get_model():
    """Get the loaded model, loading it if necessary."""
    return _load_model()


def is_model_available() -> bool:
    """Check if model file exists and can be loaded."""
    if not os.path.exists(MODEL_PATH):
        return False
    try:
        if _model is None:
            _load_model()
        return _model is not None
    except Exception:
        return False


def extract_features(payload: Dict[str, Any]) -> np.ndarray:
    """
    Extract features from behavior payload.
    
    Args:
        payload: Dictionary containing typing and mouse behavior data
        
    Returns:
        numpy array with shape (1, 4) containing [avg_hold, avg_flight, mouse_speed, idle_time]
    """
    t = payload.get("typing", {})
    m = payload.get("mouse", {})
    
    # Extract features with defaults
    avg_hold = float(t.get("avg_hold", 0))
    avg_flight = float(t.get("avg_flight", 0))
    mouse_speed = float(m.get("speed", 0))
    idle_time = float(m.get("idle_time", 0))
    
    # Validate and clamp extreme values
    avg_hold = max(0, min(avg_hold, 10000))  # Reasonable bounds
    avg_flight = max(0, min(avg_flight, 10000))
    mouse_speed = max(0, min(mouse_speed, 100))
    idle_time = max(0, min(idle_time, 10000))
    
    return np.array([[avg_hold, avg_flight, mouse_speed, idle_time]])


def normalize_score(score: float) -> float:
    """
    Normalize the decision function score to a more interpretable range.
    IsolationForest returns scores where:
    - Negative values indicate anomalies
    - Positive values indicate normal behavior
    - More negative = more anomalous
    """
    # Scale to roughly -100 to 100 range for better interpretability
    # This is a heuristic - adjust based on your model's actual score distribution
    normalized = score * 10
    return float(np.clip(normalized, -100, 100))


def score_event(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Score a behavior event using the trained model.
    
    Args:
        payload: Dictionary containing behavior data (typing, mouse, device, etc.)
        
    Returns:
        Dictionary with:
        - score: Normalized trust score (higher = more trustworthy)
        - label: "normal" or "anomaly"
        - raw_score: Raw model decision function score
    """
    try:
        model = get_model()
        X = extract_features(payload)
        
        # Apply scaler if available
        if _scaler is not None:
            X = _scaler.transform(X)
        
        # Get prediction and decision function
        pred = model.predict(X)[0]
        raw_score = float(model.decision_function(X)[0])
        
        # IsolationForest: 1 = normal, -1 = anomaly
        label = "normal" if pred == 1 else "anomaly"
        
        # Normalize score (invert so higher = more trustworthy)
        # Raw score: negative = anomaly, positive = normal
        # We want: higher score = more trustworthy
        normalized_score = normalize_score(raw_score)
        
        return {
            "score": normalized_score,
            "label": label,
            "raw_score": raw_score,
            "confidence": abs(normalized_score) / 100.0  # 0-1 confidence
        }
    except FileNotFoundError as e:
        logger.error(f"Model not available: {str(e)}")
        # Fallback: return neutral score if model unavailable
        return {
            "score": 0.0,
            "label": "unknown",
            "raw_score": 0.0,
            "confidence": 0.0,
            "error": "Model not available"
        }
    except Exception as e:
        logger.error(f"Error scoring event: {str(e)}")
        raise

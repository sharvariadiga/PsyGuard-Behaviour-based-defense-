from pydantic import BaseModel
from typing import Any, Dict, Optional

class BehaviorPayload(BaseModel):
    user_id: str
    session_id: str
    typing: Dict[str, Any]
    mouse: Dict[str, Any]
    device: Dict[str, Any]
    context: Optional[Dict[str, Any]] = {}

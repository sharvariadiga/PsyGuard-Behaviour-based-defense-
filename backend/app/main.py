from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from .db import Base, engine, SessionLocal
from . import models, schemas, scoring
import uuid
import logging

logger = logging.getLogger(__name__)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Behavioral Authentication API")

# Add CORS middleware to allow extension to connect
# Note: For Chrome extensions, we need to allow all origins since extension IDs vary
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins (safe for localhost/extension use)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    """Check model availability on startup."""
    if scoring.is_model_available():
        logger.info("✅ Model is available and ready")
    else:
        logger.warning("⚠️ Model not available. Train the model by running: python train_model.py")

@app.get("/")
def root():
    return {"message": "Behavioral Auth Backend is running 🚀"}

@app.get("/health")
def health_check():
    """Health check endpoint that includes model status."""
    model_available = scoring.is_model_available()
    return {
        "status": "healthy",
        "model_available": model_available,
        "message": "Model is ready" if model_available else "Model not available - run train_model.py"
    }


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

@app.post("/api/login")
def login(payload: dict, db: Session = Depends(get_db)):
    user_id = payload.get("user_id") or str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    user = db.query(models.User).filter(models.User.id==user_id).first()
    if not user:
        db.add(models.User(id=user_id, name=payload.get("name","demo")))
    sess = models.Session(id=session_id, user_id=user_id)
    db.add(sess); db.commit()
    return {"user_id": user_id, "session_id": session_id}

@app.post("/api/ingest")
def ingest(payload: schemas.BehaviorPayload, db: Session = Depends(get_db)):
    db.add(models.BehaviorEvent(session_id=payload.session_id, payload=payload.dict()))
    db.commit()
    result = scoring.score_event(payload.dict())
    action = "continue"
    if result["label"] == "anomaly":
        action = "lock" if result["score"] < 0 else "step_up"
    db.add(models.RiskLog(session_id=payload.session_id, score=result["score"], action=action))
    db.commit()
    return {"status":"ok","trust_score":result["score"],"action":action}

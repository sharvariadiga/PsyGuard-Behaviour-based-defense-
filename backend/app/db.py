from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

SQLALCHEMY_DATABASE_URL = "sqlite:///./behavior.db"

engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
Base = declarative_base()

def get_db():
    """
    Dependency / helper generator that yields a DB session and closes it after use.
    Tests and FastAPI dependencies can import this from app.db.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Para PostgreSQL, basta trocar por: "postgresql://usuario:senha@localhost/barbearia"
DATABASE_URL = "sqlite:///./barbearia.db"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
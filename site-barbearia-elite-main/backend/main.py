from datetime import datetime, timedelta, timezone
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from passlib.context import CryptContext
import jwt

from database import Base, engine, get_db, SessionLocal
from models import User, Barber, Service, Booking
from schemas import UserRegister, UserLogin, BookingCreate

SECRET_KEY = "chave-secreta-barbearia-elite-trocar-em-prod"
ALGORITHM = "HS256"

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Barbearia Elite API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Seed inicial (popula serviços e barbeiros se o banco estiver vazio)
@app.on_event("startup")
def seed_data():
    db = SessionLocal()
    if db.query(Barber).count() == 0:
        for name in ["Rafael Mendes", "Caio Oliveira", "Lucas Ferreira"]:
            db.add(Barber(name=name))
    if db.query(Service).count() == 0:
        services = [
            ("Low Fade", 55, "img/lowfade.jpeg"),
            ("Mid Fade", 55, "img/midfade.jpeg"),
            ("High Fade", 55, "img/highfade.jpeg"),
            ("Moicano", 55, "img/moicano.jpeg"),
            ("Corte Social", 50, "img/cortesocial.jpeg"),
            ("Mullet", 55, "img/mullet.jpeg"),
            ("Buzz Cut", 55, "img/buzzcut.jpeg"),
            ("Corte Americano", 55, "img/corteamericano.jpeg"),
        ]
        for name, price, image in services:
            db.add(Service(name=name, price=price, image=image))
    db.commit()
    db.close()

def create_token(user_id: int) -> str:
    payload = {"sub": str(user_id), "exp": datetime.now(timezone.utc) + timedelta(hours=24)}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    try:
        payload = jwt.decode(creds.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido ou expirado")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuário não encontrado")
    return user

# --- ROTAS DE AUTENTICAÇÃO ---
@app.post("/api/auth/register", status_code=201)
def register(data: UserRegister, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == data.email.lower()).first():
        raise HTTPException(status_code=400, detail="Já existe uma conta com este e-mail.")

    user = User(
        name=data.name.strip(),
        email=data.email.lower().strip(),
        phone=data.phone.strip(),
        password_hash=pwd_context.hash(data.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"token": create_token(user.id), "user": {"id": user.id, "name": user.name, "email": user.email}}

@app.post("/api/auth/login")
def login(data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email.lower().strip()).first()
    if not user or not pwd_context.verify(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="E-mail ou senha incorretos.")

    return {"token": create_token(user.id), "user": {"id": user.id, "name": user.name, "email": user.email}}

# --- ROTAS DE CATÁLOGO E SLOTS ---
@app.get("/api/services")
def list_services(db: Session = Depends(get_db)):
    return db.query(Service).all()

@app.get("/api/barbers")
def list_barbers(db: Session = Depends(get_db)):
    return db.query(Barber).all()

@app.get("/api/bookings/occupied")
def get_occupied_slots(barber_id: int, date: str, db: Session = Depends(get_db)):
    bookings = db.query(Booking).filter(Booking.barber_id == barber_id, Booking.date == date).all()
    return [b.time for b in bookings]

# --- ROTAS DE AGENDAMENTO ---
@app.post("/api/bookings", status_code=201)
def create_booking(data: BookingCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    booking = Booking(
        user_id=user.id,
        barber_id=data.barber_id,
        service_id=data.service_id,
        date=data.date,
        time=data.time,
    )
    db.add(booking)
    try:
        db.commit()
        db.refresh(booking)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Este horário acabou de ser reservado.")

    return {"id": booking.id}

@app.get("/api/bookings/{booking_id}")
def get_booking(booking_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    booking = db.query(Booking).filter(Booking.id == booking_id, Booking.user_id == user.id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Agendamento não encontrado.")

    return {
        "id": booking.id,
        "name": booking.user.name,
        "service": booking.service.name,
        "price": booking.service.price,
        "barber": booking.barber.name,
        "date": booking.date,
        "time": booking.time,
    }
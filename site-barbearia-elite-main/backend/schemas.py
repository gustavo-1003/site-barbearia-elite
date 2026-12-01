from pydantic import BaseModel, EmailStr, Field

class UserRegister(BaseModel):
    name: str = Field(min_length=3)
    email: EmailStr
    phone: str = Field(min_length=10)
    password: str = Field(min_length=8)

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class BookingCreate(BaseModel):
    service_id: int
    barber_id: int
    date: str
    time: str
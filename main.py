from fastapi import FastAPI, Depends, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from sqlalchemy import create_engine, Column, Integer, String, DateTime, case, or_
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timezone
import enum

SQLALCHEMY_DATABASE_URL = "sqlite:///./tickets.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

class TicketDB(Base):
    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(120), nullable=False)
    description = Column(String(1000), nullable=True)
    status = Column(String, default="new")
    priority = Column(String, default="normal")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

Base.metadata.create_all(bind=engine)

class StatusEnum(str, enum.Enum):
    new = "new"
    in_progress = "in_progress"
    done = "done"

class PriorityEnum(str, enum.Enum):
    low = "low"
    normal = "normal"
    high = "high"

class TicketCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=120)
    description: Optional[str] = Field(None, max_length=1000)
    priority: PriorityEnum = PriorityEnum.normal

class TicketUpdateStatus(BaseModel):
    status: StatusEnum

class TicketResponse(BaseModel):
    id: int
    title: str
    description: Optional[str]
    status: str
    priority: str
    created_at: datetime
    updated_at: datetime

    class Config:
        orm_mode = True

security = HTTPBasic()

def get_current_admin(credentials: HTTPBasicCredentials = Depends(security)):
    if credentials.username != "admin" or credentials.password != "admin":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверные логин или пароль",
            headers={"WWW-Authenticate": "Basic"},
        )
    return credentials.username

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/tickets", response_model=TicketResponse)
def create_ticket(ticket: TicketCreate, db: Session = Depends(get_db)):
    db_ticket = TicketDB(**ticket.dict())
    db.add(db_ticket)
    db.commit()
    db.refresh(db_ticket)
    return db_ticket

@app.get("/tickets", response_model=dict)
def get_tickets(
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: Optional[str] = None,
    status: Optional[StatusEnum] = None,
    priority: Optional[PriorityEnum] = None,
    sort_by: Optional[str] = Query("created_at", regex="^(created_at|priority)$"),
    sort_order: Optional[str] = Query("desc", regex="^(asc|desc)$")
):
    query = db.query(TicketDB)

    if search:
        query = query.filter(or_(
            TicketDB.title.ilike(f"%{search}%"),
            TicketDB.description.ilike(f"%{search}%")
        ))
    
    if status:
        query = query.filter(TicketDB.status == status)
    if priority:
        query = query.filter(TicketDB.priority == priority)

    if sort_by == "priority":
        priority_order = case(
            (TicketDB.priority == 'high', 3),
            (TicketDB.priority == 'normal', 2),
            (TicketDB.priority == 'low', 1),
            else_=0
        )
        if sort_order == "desc":
            query = query.order_by(priority_order.desc())
        else:
            query = query.order_by(priority_order.asc())
    else:
        col = getattr(TicketDB, sort_by)
        query = query.order_by(col.desc() if sort_order == "desc" else col.asc())

    total = query.count()
    offset = (page - 1) * limit
    tickets = query.offset(offset).limit(limit).all()

    return {
        "items": tickets,
        "total": total,
        "page": page,
        "pages": (total + limit - 1) // limit
    }

@app.patch("/tickets/{ticket_id}/status", response_model=TicketResponse)
def update_status(ticket_id: int, status_update: TicketUpdateStatus, db: Session = Depends(get_db)):
    ticket = db.query(TicketDB).filter(TicketDB.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Заявка не найдена")
    
    if ticket.status == "done":
        raise HTTPException(status_code=400, detail="Нельзя редактировать заявку в статусе done")

    ticket.status = status_update.status.value
    db.commit()
    db.refresh(ticket)
    return ticket

@app.delete("/tickets/{ticket_id}")
def delete_ticket(ticket_id: int, db: Session = Depends(get_db), admin: str = Depends(get_current_admin)):
    ticket = db.query(TicketDB).filter(TicketDB.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Заявка не найдена")
    
    if ticket.status == "done":
        raise HTTPException(status_code=400, detail="Нельзя удалить заявку в статусе done")

    db.delete(ticket)
    db.commit()
    return {"detail": "Заявка удалена"}
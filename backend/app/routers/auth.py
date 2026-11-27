from datetime import date, datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select, func, delete
from sqlalchemy.orm import Session, joinedload
from ..config import settings
from ..database import get_db
from .. import models as m
from ..security import hash_password, verify_password, make_token, current_user
from ..services.dates import analyse_ocr, validate_expiry
from ..services.returns import Policy, compute_window, return_state, validate_policy
from ..services.reminders import plan_reminders
from ..services.ocr import get_ocr
from ..services.notifier import get_provider
from ..services.scheduler import process_due
from ..schemas import *
from ..helpers import *

router = APIRouter()
@router.post("/api/auth/register", status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(m.User).where(m.User.email == body.email.lower())): raise HTTPException(409, "Email already registered")
    shop = m.Shop(name=body.shop_name); db.add(shop); db.flush()
    u = m.User(email=body.email.lower(), password_hash=hash_password(body.password), shop_id=shop.id); db.add(u)
    get_settings(db, shop.id); db.commit()
    return {"access_token": make_token(u.id), "token_type": "bearer"}
@router.post("/api/auth/login")
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    u = db.scalar(select(m.User).where(m.User.email == form.username.lower()))
    if not u or not verify_password(form.password, u.password_hash): raise HTTPException(401, "Incorrect email or password")
    return {"access_token": make_token(u.id), "token_type": "bearer"}
@router.post("/api/auth/guest")
def guest(db: Session = Depends(get_db)):
    email = "demo@shelfrakshak.local"
    u = db.scalar(select(m.User).where(m.User.email == email))
    if not u:
        shop = m.Shop(name="Shelf-Rakshak Store"); db.add(shop); db.flush()
        u = m.User(email=email, password_hash=hash_password("demo-local-only"), shop_id=shop.id); db.add(u)
        get_settings(db, shop.id); db.commit()
    return {"access_token": make_token(u.id), "token_type": "bearer"}


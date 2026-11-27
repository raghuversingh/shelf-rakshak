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
import hashlib, secrets
from datetime import timedelta
class VerifyReq(BaseModel): channel: str = Field(pattern="^(email|phone)$")
class VerifyConfirm(VerifyReq): code: str = Field(min_length=6, max_length=6)
_h = lambda c: hashlib.sha256(c.encode()).hexdigest()
@router.post("/api/settings/verify/request")
def verify_request(body: VerifyReq, db: Session = Depends(get_db), user=Depends(current_user)):
    s = get_settings(db, user.shop_id); target = s.contact_email if body.channel == "email" else s.contact_phone
    if not target: raise HTTPException(422, "Save your contact detail first")
    code = f"{secrets.randbelow(10**6):06d}"
    s.verify_channel, s.verify_code, s.verify_expires = body.channel, _h(code), datetime.utcnow() + timedelta(minutes=10); db.commit()
    # Development mode: no real message is sent, so the code is returned for local testing only.
    if settings.notification_mode == "development": return {"sent": False, "simulated": True, "dev_code": code}
    raise HTTPException(501, "Real email/SMS delivery provider is not configured")
@router.post("/api/settings/verify/confirm")
def verify_confirm(body: VerifyConfirm, db: Session = Depends(get_db), user=Depends(current_user)):
    s = get_settings(db, user.shop_id)
    if s.verify_channel != body.channel or not s.verify_code or not s.verify_expires or s.verify_expires < datetime.utcnow(): raise HTTPException(400, "Code expired or not requested")
    if not secrets.compare_digest(s.verify_code, _h(body.code)): raise HTTPException(400, "Incorrect code")
    if body.channel == "email": s.email_verified = True
    else: s.phone_verified = True
    s.verify_code = None; db.commit(); return {"verified": True}


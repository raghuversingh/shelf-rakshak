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
@router.post("/api/scan")
async def scan(file: UploadFile = File(...), user=Depends(current_user)):
    if not (file.content_type or "").startswith("image/"): raise HTTPException(415, "Please upload an image")
    try: text = get_ocr().extract_text(await file.read())
    except Exception: return {"ocr_text": "", "ocr_failed": True, **analyse_ocr("")}  # fall back to manual entry
    return {"ocr_text": text, "ocr_failed": False, **analyse_ocr(text)}  # suggestions only; nothing saved


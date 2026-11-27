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
@router.get("/api/reports")
def reports(date_from: date | None = None, date_to: date | None = None, db: Session = Depends(get_db), user=Depends(current_user)):
    bs = db.scalars(select(m.InventoryBatch).where(m.InventoryBatch.shop_id == user.shop_id)
                    .options(joinedload(m.InventoryBatch.product), joinedload(m.InventoryBatch.distributor).joinedload(m.Distributor.policy))).all()
    act = [batch_out(b) for b in bs if b.status == "active"]; cat: dict[str, float] = {}
    for o in act: cat[o["category"]] = cat.get(o["category"], 0) + o["estimated_credit"]
    inr_ = lambda b: b.returned_at and (not date_from or b.returned_at.date() >= date_from) and (not date_to or b.returned_at.date() <= date_to)
    ret = [b for b in bs if b.status == "returned" and inr_(b)]  # date range applies to recorded returns only
    return {"inventory_value": round(sum(o["estimated_credit"] for o in act), 2),
            "expired_stock_value": round(sum(o["estimated_credit"] for o in act if o["return_state"] == "expired"), 2),
            "potential_return_credit_estimated": round(sum(o["estimated_credit"] for o in act if o["return_state"] == "return_window_open"), 2),
            "credit_recorded_verified": round(sum(b.credit_received or 0 for b in ret), 2),
            "batches_returned": len(ret),
            "value_by_category": [{"category": k, "value": round(v, 2)} for k, v in cat.items()]}

@router.get("/api/notification-logs")
def notification_logs(page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db), user=Depends(current_user)):
    q = select(m.NotificationLog).where(m.NotificationLog.shop_id == user.shop_id).order_by(m.NotificationLog.id.desc())
    rows = db.scalars(q.offset((page - 1) * size).limit(size)).all()
    return [{"id": r.id, "notification_id": r.notification_id, "channel": r.channel, "status": r.status, "simulated": r.simulated, "at": r.created_at} for r in rows]

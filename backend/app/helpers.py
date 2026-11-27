from datetime import date, datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select, func, delete
from sqlalchemy.orm import Session, joinedload
from .config import settings
from .database import get_db
from . import models as m
from .security import hash_password, verify_password, make_token, current_user
from .services.dates import analyse_ocr, validate_expiry
from .services.returns import Policy, compute_window, return_state, validate_policy
from .services.reminders import plan_reminders
from .services.ocr import get_ocr
from .services.notifier import get_provider
from .services.scheduler import process_due
from .schemas import *
today = lambda: date.today()
ACTIVITY = {"batch.create": "Batch added", "batch.update": "Batch edited", "batch.delete": "Batch deleted", "batch.return": "Return recorded", "distributor.create": "Distributor added", "distributor.update": "Distributor updated", "distributor.delete": "Distributor deleted", "demo.seed": "Demo data loaded"}
def describe(a) -> str: return f"{ACTIVITY.get(a.action, a.action)} · {a.created_at:%d/%m/%Y %H:%M}"
def priority_alerts(out: list, return_days: int, expiry_days: int) -> list:
    """Alerts state facts only. Never suggests discounting (medicines/regulated goods are not special-cased because no discounts are ever proposed)."""
    t, alerts = today(), []
    for o in out:
        name, exp = o["product_name"], date.fromisoformat(o["expiry_date"]); left = (exp - t).days
        if o["return_state"] == "expired": alerts.append(("critical", o["id"], f"{name} has expired"))
        elif o["return_state"] == "return_window_open" and (o["return_cutoff"] - t).days <= return_days:
            alerts.append(("high", o["id"], f"{name}: last day to return to distributor in {(o['return_cutoff'] - t).days} day(s)"))
        elif left <= expiry_days: alerts.append(("medium", o["id"], f"{name} expires in {left} day(s)"))
        elif o["return_state"] == "return_window_missed": alerts.append(("low", o["id"], f"{name}: distributor return window has passed"))
    order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    return [{"level": l, "batch_id": i, "message": msg} for l, i, msg in sorted(alerts, key=lambda a: order[a[0]])[:10]]
def audit(db, shop_id, action, detail=""): db.add(m.AuditLog(shop_id=shop_id, action=action, detail=detail[:255]))
def policy_of(d): return Policy(d.policy.window_open_days, d.policy.cutoff_days) if d and d.policy else None
def get_settings(db, shop_id):
    s = db.get(m.ShopSettings, shop_id)
    if not s: s = m.ShopSettings(shop_id=shop_id); db.add(s); db.flush()
    return s
def own_batch(db, user, bid) -> m.InventoryBatch:
    b = db.scalar(select(m.InventoryBatch).where(m.InventoryBatch.id == bid, m.InventoryBatch.shop_id == user.shop_id)
                  .options(joinedload(m.InventoryBatch.product), joinedload(m.InventoryBatch.distributor).joinedload(m.Distributor.policy)))
    if not b: raise HTTPException(404, "Batch not found")  # 404, not 403: don't leak other shops' ids
    return b
def own_distributor(db, user, did):
    d = db.scalar(select(m.Distributor).where(m.Distributor.id == did, m.Distributor.shop_id == user.shop_id))
    if not d: raise HTTPException(404, "Distributor not found")
    return d
def batch_out(b: m.InventoryBatch) -> dict:
    p = policy_of(b.distributor); w = compute_window(b.expiry_date, p) if p else {}
    return {"id": b.id, "product_name": b.product.name, "category": b.product.category, "batch_number": b.batch_number,
            "quantity": b.quantity, "purchase_price": b.purchase_price, "expiry_date": b.expiry_date.isoformat(),
            "status": b.status, "distributor_id": b.distributor_id, "entry_method": b.entry_method,
            "ocr_detected_date": b.ocr_detected_date and b.ocr_detected_date.isoformat(), "ocr_text": b.ocr_text,
            "verification_status": b.verification_status, "confirmed_at": b.confirmed_at,
            "window_opens": w.get("window_opens"), "return_cutoff": w.get("return_cutoff"),  # server-computed
            "return_state": return_state(b.expiry_date, p, today()), "credit_received": b.credit_received,
            "estimated_credit": round(b.quantity * b.purchase_price, 2)}  # ESTIMATE only; never "recovered"
def reschedule(db, b: m.InventoryBatch, shop_id):
    db.execute(delete(m.Notification).where(m.Notification.batch_id == b.id, m.Notification.status == "pending"))
    if b.status != "active": return
    s = get_settings(db, shop_id)
    ch = [c for c, on in (("email", s.email_on), ("sms", s.sms_on), ("whatsapp", s.whatsapp_on)) if on]
    existing = set(db.scalars(select(m.Notification.dedupe_key).where(m.Notification.batch_id == b.id)))
    for r in plan_reminders(b.id, b.expiry_date, policy_of(b.distributor), s.return_reminder_days, s.expiry_reminder_days, ch, today()):
        if r.dedupe_key not in existing:  # prevent duplicates
            db.add(m.Notification(shop_id=shop_id, batch_id=b.id, kind=r.kind, channel=r.channel, scheduled_for=r.due,
                                  was_late=r.already_passed, dedupe_key=r.dedupe_key, simulated=settings.notification_mode == "development"))


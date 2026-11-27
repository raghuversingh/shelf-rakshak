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
@router.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db), user=Depends(current_user)):
    bs = db.scalars(select(m.InventoryBatch).where(m.InventoryBatch.shop_id == user.shop_id, m.InventoryBatch.status == "active")
                    .options(joinedload(m.InventoryBatch.product), joinedload(m.InventoryBatch.distributor).joinedload(m.Distributor.policy))).all()
    out = [batch_out(b) for b in bs]; st_ = get_settings(db, user.shop_id); soon, rdays = st_.expiry_reminder_days, st_.return_reminder_days
    cat: dict[str, float] = {}
    for o in out: cat[o["category"]] = round(cat.get(o["category"], 0) + o["estimated_credit"], 2)
    return {"total_batches": len(out), "priority_alerts": priority_alerts(out, rdays, soon),
            "return_window_batches": sum(o["return_state"] == "return_window_open" for o in out),
            "expiring_soon": sum(o["return_state"] != "expired" and (date.fromisoformat(o["expiry_date"]) - today()).days <= soon for o in out),
            "expired": sum(o["return_state"] == "expired" for o in out),
            "estimated_eligible_credit": round(sum(o["estimated_credit"] for o in out if o["return_state"] == "return_window_open"), 2),
            "value_by_category": [{"category": k, "value": v} for k, v in cat.items()],
            "recent_activity": [describe(a) for a in db.scalars(select(m.AuditLog).where(m.AuditLog.shop_id == user.shop_id).order_by(m.AuditLog.id.desc()).limit(5))]}
@router.get("/api/settings")
def read_settings(db: Session = Depends(get_db), user=Depends(current_user)):
    s = get_settings(db, user.shop_id); db.commit()
    hide = {"shop_id", "verify_channel", "verify_code", "verify_expires"}
    return {c.name: getattr(s, c.name) for c in s.__table__.columns if c.name not in hide}
@router.put("/api/settings")
def save_settings(body: SettingsIn, db: Session = Depends(get_db), user=Depends(current_user)):
    s = get_settings(db, user.shop_id)
    if body.contact_email != s.contact_email: s.email_verified = False  # changed contact must be re-verified
    if body.contact_phone != s.contact_phone: s.phone_verified = False
    for k, v in body.model_dump().items(): setattr(s, k, v)
    db.flush()
    for b in db.scalars(select(m.InventoryBatch).where(m.InventoryBatch.shop_id == user.shop_id, m.InventoryBatch.status == "active")
                        .options(joinedload(m.InventoryBatch.distributor).joinedload(m.Distributor.policy))): reschedule(db, b, user.shop_id)
    db.commit(); return body
@router.get("/api/reminders")
def reminders(db: Session = Depends(get_db), user=Depends(current_user)):
    ns = db.scalars(select(m.Notification).where(m.Notification.shop_id == user.shop_id).order_by(m.Notification.scheduled_for)).all()
    return [{"id": n.id, "batch_id": n.batch_id, "kind": n.kind, "channel": n.channel, "scheduled_for": n.scheduled_for,
             "status": n.status, "was_late": n.was_late, "simulated": n.simulated} for n in ns]
@router.post("/api/reminders/run-due")
def run_due(db: Session = Depends(get_db), user=Depends(current_user)):
    """Manual tick of the same function the background scheduler runs."""
    return {"processed": process_due(db, user.shop_id), "mode": settings.notification_mode}

@router.post("/api/demo/seed")
def seed_demo(db: Session = Depends(get_db), user=Depends(current_user)):
    if settings.notification_mode != "development":
        raise HTTPException(403, "Demo seeding is only available in development mode")
    if db.scalar(select(func.count(m.InventoryBatch.id)).where(m.InventoryBatch.shop_id == user.shop_id)) > 0:
        return {"seeded": False, "message": "Shop already has inventory batches"}
    t = today()
    dist_specs = [("MedPlus Pharma Distributors", 90, 30), ("HealthCare Agencies", 60, 15), ("Sunrise FMCG Supply", 45, 7)]
    dists = []
    for name, w_open, cutoff in dist_specs:
        d = db.scalar(select(m.Distributor).where(m.Distributor.shop_id == user.shop_id, m.Distributor.name == name))
        if not d:
            d = m.Distributor(shop_id=user.shop_id, name=name, policy=m.DistributorPolicy(window_open_days=w_open, cutoff_days=cutoff))
            db.add(d); db.flush()
        dists.append(d)
    samples = [
        ("Paracetamol 500mg Strip", "medicines", "PCM-2401", 40, 28.0, t + timedelta(days=45), dists[0].id, "active", None),
        ("Amoxicillin 250mg Caps", "medicines", "AMX-119", 18, 85.0, t + timedelta(days=33), dists[0].id, "active", None),
        ("Vitamin C Chewables", "supplements", "VIT-882", 25, 120.0, t + timedelta(days=10), dists[1].id, "active", None),
        ("Protein Shake Vanilla 500g", "nutrition", "PRO-405", 12, 450.0, t + timedelta(days=150), dists[1].id, "active", None),
        ("Whole Wheat Biscuits", "snacks", "WWB-091", 30, 35.0, t - timedelta(days=4), dists[2].id, "active", None),
        ("Cough Syrup 100ml", "medicines", "CSY-773", 20, 92.5, t + timedelta(days=20), dists[0].id, "returned", 1850.0),
    ]
    for pname, cat, bno, qty, price, exp, did, status, credit in samples:
        prod = db.scalar(select(m.Product).where(m.Product.shop_id == user.shop_id, m.Product.name == pname))
        if not prod:
            prod = m.Product(shop_id=user.shop_id, name=pname, category=cat); db.add(prod); db.flush()
        b = m.InventoryBatch(
            shop_id=user.shop_id, product_id=prod.id, distributor_id=did, batch_number=bno,
            quantity=qty, purchase_price=price, expiry_date=exp, status=status,
            entry_method="manual", verification_status="manual", confirmed_at=datetime.now(timezone.utc),
            credit_received=credit, returned_at=datetime.now(timezone.utc) if status == "returned" else None,
        )
        db.add(b); db.flush()
        if status == "active":
            b = own_batch(db, user, b.id)
            reschedule(db, b, user.shop_id)
    audit(db, user.shop_id, "demo.seed", f"{len(samples)} batches")
    db.commit()
    return {"seeded": True, "batches": len(samples)}

@router.delete("/api/demo/seed", status_code=200)
def clear_demo(db: Session = Depends(get_db), user=Depends(current_user)):
    if settings.notification_mode != "development":
        raise HTTPException(403, "Demo clearing is only available in development mode")
    db.execute(delete(m.NotificationLog).where(m.NotificationLog.shop_id == user.shop_id))
    db.execute(delete(m.Notification).where(m.Notification.shop_id == user.shop_id))
    for b in db.scalars(select(m.InventoryBatch).where(m.InventoryBatch.shop_id == user.shop_id)).all():
        db.delete(b)
    db.execute(delete(m.AuditLog).where(m.AuditLog.shop_id == user.shop_id))
    for d in db.scalars(select(m.Distributor).where(m.Distributor.shop_id == user.shop_id)).all():
        db.delete(d)
    for p in db.scalars(select(m.Product).where(m.Product.shop_id == user.shop_id)).all():
        db.delete(p)
    db.commit()
    return {"cleared": True}


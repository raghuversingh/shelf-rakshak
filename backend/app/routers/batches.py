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
def apply_batch(db, user, b: m.InventoryBatch | None, body: BatchIn) -> m.InventoryBatch:
    if not body.expiry_confirmed: raise HTTPException(422, "Expiry date must be explicitly confirmed before saving")
    errs = validate_expiry(body.expiry_date, today())
    if errs: raise HTTPException(422, "; ".join(errs))
    if body.distributor_id: own_distributor(db, user, body.distributor_id)
    prod = db.scalar(select(m.Product).where(m.Product.shop_id == user.shop_id, m.Product.name == body.product_name.strip()))
    if not prod: prod = m.Product(shop_id=user.shop_id, name=body.product_name.strip(), category=body.category); db.add(prod); db.flush()
    elif prod.category != body.category: prod.category = body.category
    b = b or m.InventoryBatch(shop_id=user.shop_id); db.add(b)
    b.product_id = prod.id; b.distributor_id = body.distributor_id; b.batch_number = body.batch_number
    b.quantity = body.quantity; b.purchase_price = body.purchase_price; b.expiry_date = body.expiry_date
    b.entry_method = body.entry_method; b.ocr_text = body.ocr_text; b.ocr_detected_date = body.ocr_detected_date
    b.verification_status = "confirmed" if body.entry_method == "camera" else "manual"
    b.confirmed_at = datetime.now(timezone.utc); db.flush()
    return b
@router.post("/api/batches", status_code=201)
def create_batch(body: BatchIn, db: Session = Depends(get_db), user=Depends(current_user)):
    b = apply_batch(db, user, None, body); audit(db, user.shop_id, "batch.create", f"{b.id}")
    db.flush(); b = own_batch(db, user, b.id); reschedule(db, b, user.shop_id); db.commit(); return batch_out(b)
@router.get("/api/batches")
def list_batches(q: str | None = None, status: str | None = None, distributor_id: int | None = None, state: str | None = None,
                 page: int = Query(1, ge=1), size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db), user=Depends(current_user)):
    st = select(m.InventoryBatch).join(m.Product).where(m.InventoryBatch.shop_id == user.shop_id)
    if q: st = st.where(m.Product.name.ilike(f"%{q}%"))
    if status: st = st.where(m.InventoryBatch.status == status)
    if distributor_id: st = st.where(m.InventoryBatch.distributor_id == distributor_id)
    rows = db.scalars(st.options(joinedload(m.InventoryBatch.product), joinedload(m.InventoryBatch.distributor).joinedload(m.Distributor.policy))
                      .order_by(m.InventoryBatch.expiry_date)).all()
    items = [batch_out(b) for b in rows]
    if state: items = [i for i in items if i["return_state"] == state]  # state is computed server-side
    lo = (page - 1) * size
    return {"total": len(items), "page": page, "size": size, "items": items[lo:lo + size]}
@router.get("/api/batches/{bid}")
def get_batch(bid: int, db: Session = Depends(get_db), user=Depends(current_user)): return batch_out(own_batch(db, user, bid))
@router.put("/api/batches/{bid}")
def edit_batch(bid: int, body: BatchIn, db: Session = Depends(get_db), user=Depends(current_user)):
    b = apply_batch(db, user, own_batch(db, user, bid), body); audit(db, user.shop_id, "batch.update", str(bid))
    db.flush(); db.refresh(b); reschedule(db, own_batch(db, user, bid), user.shop_id); db.commit(); return batch_out(own_batch(db, user, bid))
@router.delete("/api/batches/{bid}", status_code=204)
def delete_batch(bid: int, db: Session = Depends(get_db), user=Depends(current_user)):
    b = own_batch(db, user, bid); db.execute(delete(m.Notification).where(m.Notification.batch_id == bid))
    db.delete(b); audit(db, user.shop_id, "batch.delete", str(bid)); db.commit()
@router.post("/api/batches/{bid}/return")
def record_return(bid: int, body: ReturnIn, db: Session = Depends(get_db), user=Depends(current_user)):
    b = own_batch(db, user, bid)  # credit counts as recovered ONLY after this explicit call
    b.status, b.credit_received, b.returned_at = "returned", body.credit_received, datetime.now(timezone.utc)
    reschedule(db, b, user.shop_id); audit(db, user.shop_id, "batch.return", f"{bid}:{body.credit_received}"); db.commit(); return batch_out(b)


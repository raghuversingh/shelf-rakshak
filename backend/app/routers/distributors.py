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
@router.post("/api/distributors", status_code=201)
def add_distributor(body: DistributorIn, db: Session = Depends(get_db), user=Depends(current_user)):
    validate_policy(Policy(body.policy.window_open_days, body.policy.cutoff_days))
    d = m.Distributor(shop_id=user.shop_id, name=body.name, policy=m.DistributorPolicy(**body.policy.model_dump()))
    db.add(d); audit(db, user.shop_id, "distributor.create", body.name); db.commit()
    return {"id": d.id, "name": d.name, **body.policy.model_dump()}
@router.get("/api/distributors")
def list_distributors(db: Session = Depends(get_db), user=Depends(current_user)):
    ds = db.scalars(select(m.Distributor).where(m.Distributor.shop_id == user.shop_id).options(joinedload(m.Distributor.policy))).all()
    return [{"id": d.id, "name": d.name, "window_open_days": d.policy.window_open_days, "cutoff_days": d.policy.cutoff_days} for d in ds]
@router.put("/api/distributors/{did}")
def edit_distributor(did: int, body: DistributorIn, db: Session = Depends(get_db), user=Depends(current_user)):
    d = own_distributor(db, user, did); validate_policy(Policy(body.policy.window_open_days, body.policy.cutoff_days))
    d.name = body.name; d.policy.window_open_days = body.policy.window_open_days; d.policy.cutoff_days = body.policy.cutoff_days
    for b in db.scalars(select(m.InventoryBatch).where(m.InventoryBatch.distributor_id == did, m.InventoryBatch.status == "active")
                        .options(joinedload(m.InventoryBatch.distributor).joinedload(m.Distributor.policy))): reschedule(db, b, user.shop_id)
    audit(db, user.shop_id, "distributor.update", body.name); db.commit(); return {"id": d.id}
@router.delete("/api/distributors/{did}", status_code=204)
def delete_distributor(did: int, db: Session = Depends(get_db), user=Depends(current_user)):
    d = own_distributor(db, user, did)
    batches = db.scalars(select(m.InventoryBatch).where(m.InventoryBatch.distributor_id == did)).all()
    for b in batches:
        b.distributor_id = None
        if b.status == "active":
            db.flush()
            reschedule(db, b, user.shop_id)
    name = d.name; db.delete(d); audit(db, user.shop_id, "distributor.delete", name); db.commit()


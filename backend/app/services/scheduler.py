"""Dev scheduler. Replace run_loop with EventBridge Scheduler invoking process_due; business logic stays here."""
import asyncio
from datetime import date
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..config import settings
from ..database import SessionLocal
from .. import models as m
from .notifier import get_provider

def process_due(db: Session, shop_id: int | None = None) -> int:
    q = select(m.Notification).where(m.Notification.status == "pending", m.Notification.scheduled_for <= date.today())
    if shop_id is not None: q = q.where(m.Notification.shop_id == shop_id)
    prov, n_sent = get_provider(), 0
    for n in db.scalars(q).all():
        n.status, n.simulated = prov.send(n.channel, None, f"{n.kind} reminder batch {n.batch_id}"); n_sent += 1
        db.add(m.NotificationLog(notification_id=n.id, shop_id=n.shop_id, channel=n.channel, status=n.status, simulated=n.simulated))
    db.commit(); return n_sent

def _tick():
    with SessionLocal() as db: process_due(db)

async def run_loop():
    while True:
        await asyncio.sleep(settings.scheduler_interval_seconds)
        try: await asyncio.to_thread(_tick)
        except Exception: pass  # keep the loop alive; failures surface as pending reminders

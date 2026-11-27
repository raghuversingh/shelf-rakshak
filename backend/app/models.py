from datetime import date, datetime, timezone
from sqlalchemy import ForeignKey, String, Integer, Float, Date, DateTime, Boolean, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base
now = lambda: datetime.now(timezone.utc)
class Shop(Base):
    __tablename__ = "shops"
    id: Mapped[int] = mapped_column(primary_key=True); name: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
class Distributor(Base):
    __tablename__ = "distributors"
    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    policy: Mapped["DistributorPolicy"] = relationship(uselist=False, cascade="all, delete-orphan")
class DistributorPolicy(Base):
    __tablename__ = "distributor_policies"
    id: Mapped[int] = mapped_column(primary_key=True)
    distributor_id: Mapped[int] = mapped_column(ForeignKey("distributors.id"), unique=True)
    window_open_days: Mapped[int] = mapped_column(Integer); cutoff_days: Mapped[int] = mapped_column(Integer)
class Product(Base):
    __tablename__ = "products"
    __table_args__ = (UniqueConstraint("shop_id", "name"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    name: Mapped[str] = mapped_column(String(160)); category: Mapped[str] = mapped_column(String(60), default="general")
class InventoryBatch(Base):
    __tablename__ = "inventory_batches"
    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    distributor_id: Mapped[int | None] = mapped_column(ForeignKey("distributors.id"), nullable=True)
    batch_number: Mapped[str] = mapped_column(String(60), default="")
    quantity: Mapped[int] = mapped_column(Integer); purchase_price: Mapped[float] = mapped_column(Float)
    expiry_date: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(20), default="active", index=True)  # active|returned|disposed
    entry_method: Mapped[str] = mapped_column(String(10), default="manual")
    ocr_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    ocr_detected_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(20), default="manual")  # manual|confirmed
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    credit_received: Mapped[float | None] = mapped_column(Float, nullable=True)  # only set on recorded return
    returned_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    product: Mapped[Product] = relationship(); distributor: Mapped[Distributor | None] = relationship()
class ShopSettings(Base):
    __tablename__ = "shop_settings"
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), primary_key=True)
    return_reminder_days: Mapped[int] = mapped_column(Integer, default=7)
    expiry_reminder_days: Mapped[int] = mapped_column(Integer, default=15)
    email_on: Mapped[bool] = mapped_column(Boolean, default=True)
    sms_on: Mapped[bool] = mapped_column(Boolean, default=False)
    whatsapp_on: Mapped[bool] = mapped_column(Boolean, default=False)
    contact_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    verify_channel: Mapped[str | None] = mapped_column(String(10), nullable=True)
    verify_code: Mapped[str | None] = mapped_column(String(64), nullable=True)  # sha256 of code
    verify_expires: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("inventory_batches.id"), index=True)
    kind: Mapped[str] = mapped_column(String(10)); channel: Mapped[str] = mapped_column(String(10))
    scheduled_for: Mapped[date] = mapped_column(Date, index=True)
    was_late: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending|sent|failed
    simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    dedupe_key: Mapped[str] = mapped_column(String(80), unique=True)
class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    shop_id: Mapped[int] = mapped_column(Integer, index=True); action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str] = mapped_column(String(255), default=""); created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

class NotificationLog(Base):
    __tablename__ = "notification_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    notification_id: Mapped[int] = mapped_column(ForeignKey("notifications.id"), index=True)
    shop_id: Mapped[int] = mapped_column(ForeignKey("shops.id"), index=True)
    channel: Mapped[str] = mapped_column(String(10)); status: Mapped[str] = mapped_column(String(10))
    simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)

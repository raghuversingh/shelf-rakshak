from datetime import date
from pydantic import BaseModel, EmailStr, Field
class RegisterIn(BaseModel): email: EmailStr; password: str = Field(min_length=8); shop_name: str = Field(min_length=1)
class PolicyIn(BaseModel): window_open_days: int = Field(ge=0, le=730); cutoff_days: int = Field(ge=0, le=730)
class DistributorIn(BaseModel): name: str = Field(min_length=1); policy: PolicyIn
class BatchIn(BaseModel):
    product_name: str = Field(min_length=1); category: str = "general"; batch_number: str = ""
    quantity: int = Field(gt=0); purchase_price: float = Field(ge=0)
    expiry_date: date; expiry_confirmed: bool            # shopkeeper must explicitly confirm
    distributor_id: int | None = None
    entry_method: str = Field("manual", pattern="^(manual|camera)$")
    ocr_text: str | None = None; ocr_detected_date: date | None = None
class ReturnIn(BaseModel): credit_received: float = Field(ge=0)
class SettingsIn(BaseModel):
    return_reminder_days: int = Field(ge=0, le=365); expiry_reminder_days: int = Field(ge=0, le=365)
    email_on: bool; sms_on: bool; whatsapp_on: bool
    contact_email: EmailStr | None = None; contact_phone: str | None = Field(None, pattern=r"^\+?\d{10,13}$")


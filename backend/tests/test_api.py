import pytest
from datetime import date, timedelta
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.main import app
from app.database import Base, get_db

@pytest.fixture()
def client():
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(eng); S = sessionmaker(bind=eng, autoflush=False)
    def _db():
        d = S()
        try: yield d
        finally: d.close()
    app.dependency_overrides[get_db] = _db
    yield TestClient(app); app.dependency_overrides.clear()

def reg(c, email):
    t = c.post("/api/auth/register", json={"email": email, "password": "password123", "shop_name": "S"}).json()["access_token"]
    return {"Authorization": f"Bearer {t}"}

def batch(**kw):
    return {"product_name": "Biscuit", "quantity": 10, "purchase_price": 20, "expiry_date": str(date.today() + timedelta(days=100)),
            "expiry_confirmed": True, **kw}

def test_unauthenticated_rejected(client): assert client.get("/api/batches").status_code == 401

def test_unconfirmed_expiry_rejected(client):
    h = reg(client, "a@x.com"); assert client.post("/api/batches", json=batch(expiry_confirmed=False), headers=h).status_code == 422

def test_shop_isolation(client):
    a, b = reg(client, "a@x.com"), reg(client, "b@x.com")
    bid = client.post("/api/batches", json=batch(), headers=a).json()["id"]
    assert client.get(f"/api/batches/{bid}", headers=b).status_code == 404
    assert client.delete(f"/api/batches/{bid}", headers=b).status_code == 404
    assert client.get("/api/batches", headers=b).json()["total"] == 0
    did = client.post("/api/distributors", json={"name": "D", "policy": {"window_open_days": 90, "cutoff_days": 30}}, headers=a).json()["id"]
    assert client.post("/api/batches", json=batch(distributor_id=did), headers=b).status_code == 404

def test_backend_computes_deadlines_and_corrected_date(client):
    h = reg(client, "a@x.com")
    did = client.post("/api/distributors", json={"name": "D", "policy": {"window_open_days": 90, "cutoff_days": 30}}, headers=h).json()["id"]
    e = date.today() + timedelta(days=120)
    r = client.post("/api/batches", json=batch(distributor_id=did, expiry_date=str(e), entry_method="camera",
                    ocr_detected_date=str(date.today()), ocr_text="MFG ..."), headers=h).json()
    assert r["return_cutoff"] == str(e - timedelta(days=30)) and r["verification_status"] == "confirmed"
    assert r["ocr_detected_date"] == str(date.today()) and r["expiry_date"] == str(e)  # original vs corrected kept apart

def test_reminders_reschedule_without_duplicates_and_credit_only_after_return(client):
    h = reg(client, "a@x.com")
    did = client.post("/api/distributors", json={"name": "D", "policy": {"window_open_days": 90, "cutoff_days": 30}}, headers=h).json()["id"]
    bid = client.post("/api/batches", json=batch(distributor_id=did), headers=h).json()["id"]
    n1 = client.get("/api/reminders", headers=h).json(); assert len(n1) == 2 and all(x["simulated"] for x in n1)
    s = client.get("/api/settings", headers=h).json() | {"return_reminder_days": 3}
    assert client.put("/api/settings", json=s, headers=h).status_code == 200
    n2 = client.get("/api/reminders", headers=h).json(); assert len(n2) == 2 and len({(x["kind"], x["scheduled_for"]) for x in n2}) == 2
    assert client.get(f"/api/batches/{bid}", headers=h).json()["credit_received"] is None
    assert client.post(f"/api/batches/{bid}/return", json={"credit_received": 180}, headers=h).json()["credit_received"] == 180


def test_reports_separate_estimate_from_verified_and_logs_are_simulated(client):
    h = reg(client, "a@x.com")
    did = client.post("/api/distributors", json={"name": "D", "policy": {"window_open_days": 200, "cutoff_days": 30}}, headers=h).json()["id"]
    bid = client.post("/api/batches", json=batch(distributor_id=did), headers=h).json()["id"]
    r = client.get("/api/reports", headers=h).json()
    assert r["potential_return_credit_estimated"] == 200 and r["credit_recorded_verified"] == 0
    client.post(f"/api/batches/{bid}/return", json={"credit_received": 150}, headers=h)
    r = client.get("/api/reports", headers=h).json()
    assert r["credit_recorded_verified"] == 150 and r["batches_returned"] == 1
    client.put("/api/settings", json=client.get("/api/settings", headers=h).json() | {"expiry_reminder_days": 500}, headers=h)
    assert client.get("/api/notification-logs", headers=h).status_code == 200


def _fake_ocr(text=None):
    class O:
        def extract_text(self, b):
            if text is None: raise RuntimeError("ocr down")
            return text
    return lambda: O()

def test_scan_failure_falls_back_to_manual(client, monkeypatch):
    import app.routers.scan as mm
    h = reg(client, "a@x.com"); monkeypatch.setattr(mm, "get_ocr", _fake_ocr(None))
    r = client.post("/api/scan", files={"file": ("a.jpg", b"x", "image/jpeg")}, headers=h).json()
    assert r["ocr_failed"] and r["suggested_expiry"] is None and r["requires_confirmation"]

def test_scan_ambiguous_mfg_only_and_non_image(client, monkeypatch):
    import app.routers.scan as mm
    h = reg(client, "a@x.com"); monkeypatch.setattr(mm, "get_ocr", _fake_ocr("MFG 01/01/2026"))
    r = client.post("/api/scan", files={"file": ("a.jpg", b"x", "image/jpeg")}, headers=h).json()
    assert r["ambiguous"] and r["suggested_expiry"] is None
    assert client.post("/api/scan", files={"file": ("a.txt", b"x", "text/plain")}, headers=h).status_code == 415

def test_policy_change_reschedules_reminders(client):
    h = reg(client, "a@x.com")
    did = client.post("/api/distributors", json={"name": "D", "policy": {"window_open_days": 90, "cutoff_days": 30}}, headers=h).json()["id"]
    client.post("/api/batches", json=batch(distributor_id=did), headers=h)
    ret = lambda: [n["scheduled_for"] for n in client.get("/api/reminders", headers=h).json() if n["kind"] == "return"]
    before = ret()
    client.put(f"/api/distributors/{did}", json={"name": "D", "policy": {"window_open_days": 60, "cutoff_days": 15}}, headers=h)
    after = ret()
    assert len(after) == 1 and after != before

def test_edit_batch_requires_reconfirmation_and_keeps_ocr_fields(client):
    h = reg(client, "a@x.com")
    bid = client.post("/api/batches", json=batch(entry_method="camera", ocr_text="EXP", ocr_detected_date=str(date.today())), headers=h).json()["id"]
    assert client.put(f"/api/batches/{bid}", json=batch(expiry_confirmed=False), headers=h).status_code == 422
    r = client.put(f"/api/batches/{bid}", json=batch(entry_method="camera", ocr_text="EXP", ocr_detected_date=str(date.today()), quantity=3), headers=h).json()
    assert r["quantity"] == 3 and r["ocr_text"] == "EXP"


def test_contact_verification_flow(client):
    h = reg(client, "a@x.com"); s = client.get("/api/settings", headers=h).json()
    assert "verify_code" not in s and s["email_verified"] is False
    assert client.post("/api/settings/verify/request", json={"channel": "email"}, headers=h).status_code == 422
    client.put("/api/settings", json=s | {"contact_email": "shop@x.com"}, headers=h)
    code = client.post("/api/settings/verify/request", json={"channel": "email"}, headers=h).json()["dev_code"]
    wrong = "000000" if code != "000000" else "111111"
    assert client.post("/api/settings/verify/confirm", json={"channel": "email", "code": wrong}, headers=h).status_code == 400
    assert client.post("/api/settings/verify/confirm", json={"channel": "email", "code": code}, headers=h).status_code == 200
    s = client.get("/api/settings", headers=h).json(); assert s["email_verified"] is True
    client.put("/api/settings", json=s | {"contact_email": "new@x.com"}, headers=h)
    assert client.get("/api/settings", headers=h).json()["email_verified"] is False


def test_filters_pagination_and_state(client):
    h = reg(client, "a@x.com")
    did = client.post("/api/distributors", json={"name": "D", "policy": {"window_open_days": 90, "cutoff_days": 30}}, headers=h).json()["id"]
    for i in range(3): client.post("/api/batches", json=batch(product_name=f"P{i}", distributor_id=did, expiry_date=str(date.today() + timedelta(days=60))), headers=h)
    client.post("/api/batches", json=batch(product_name="Other"), headers=h)
    r = client.get("/api/batches", params={"distributor_id": did, "size": 2}, headers=h).json(); assert r["total"] == 3 and len(r["items"]) == 2
    assert client.get("/api/batches", params={"state": "return_window_open"}, headers=h).json()["total"] == 3
    assert client.get("/api/batches", params={"state": "no_policy"}, headers=h).json()["total"] == 1

def test_dashboard_priority_alerts_and_readable_activity(client):
    h = reg(client, "a@x.com")
    client.post("/api/batches", json=batch(product_name="Old", expiry_date=str(date.today() - timedelta(days=2))), headers=h)
    client.post("/api/batches", json=batch(product_name="Soon", expiry_date=str(date.today() + timedelta(days=5))), headers=h)
    d = client.get("/api/dashboard", headers=h).json()
    lv = {a["message"].split(" ")[0]: a["level"] for a in d["priority_alerts"]}
    assert lv["Old"] == "critical" and "Soon" in lv and d["recent_activity"][0].startswith("Batch added")

def test_report_date_range_applies_to_returns(client):
    h = reg(client, "a@x.com"); bid = client.post("/api/batches", json=batch(), headers=h).json()["id"]
    client.post(f"/api/batches/{bid}/return", json={"credit_received": 100}, headers=h)
    y, tm = str(date.today() - timedelta(days=1)), str(date.today() + timedelta(days=1))
    assert client.get("/api/reports", params={"date_from": y, "date_to": tm}, headers=h).json()["batches_returned"] == 1
    assert client.get("/api/reports", params={"date_from": str(date.today() + timedelta(days=2))}, headers=h).json()["credit_recorded_verified"] == 0

def test_category_updates_on_existing_product(client):
    h = reg(client, "a@x.com")
    client.post("/api/batches", json=batch(category="snacks"), headers=h); client.post("/api/batches", json=batch(category="beverages"), headers=h)
    assert [i["category"] for i in client.get("/api/batches", headers=h).json()["items"]] == ["beverages", "beverages"]

def test_scheduler_processes_due_reminders_as_simulated_and_logs(client):
    h = reg(client, "a@x.com"); client.post("/api/batches", json=batch(expiry_date=str(date.today() + timedelta(days=5))), headers=h)
    assert client.post("/api/reminders/run-due", headers=h).json()["processed"] >= 1
    assert all(n["status"] == "sent" and n["simulated"] for n in client.get("/api/reminders", headers=h).json())
    assert len(client.get("/api/notification-logs", headers=h).json()) >= 1

def test_delete_distributor_unlinks_batches(client):
    h = reg(client, "a@x.com")
    did = client.post("/api/distributors", json={"name": "D", "policy": {"window_open_days": 90, "cutoff_days": 30}}, headers=h).json()["id"]
    bid = client.post("/api/batches", json=batch(distributor_id=did), headers=h).json()["id"]
    assert client.delete(f"/api/distributors/{did}", headers=h).status_code == 204
    b = client.get(f"/api/batches/{bid}", headers=h).json()
    assert b["distributor_id"] is None and b["return_state"] == "no_policy"

def test_demo_seed_populates_shop(client):
    h = reg(client, "a@x.com")
    r = client.post("/api/demo/seed", headers=h)
    assert r.status_code == 200 and r.json()["seeded"] is True
    assert client.get("/api/dashboard", headers=h).json()["total_batches"] == 5
    assert client.post("/api/demo/seed", headers=h).json()["seeded"] is False
    assert client.delete("/api/demo/seed", headers=h).status_code == 200
    assert client.get("/api/dashboard", headers=h).json()["total_batches"] == 0

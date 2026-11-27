from datetime import date
import pytest
from app.services.dates import analyse_ocr, find_dates, validate_expiry
from app.services.returns import Policy, compute_window, return_state
from app.services.reminders import plan_reminders

T = date(2026, 11, 23)

def test_single_labelled_expiry_is_suggested_but_needs_confirmation():
    r = analyse_ocr("MFG 01/03/2026 EXP 28/02/2027")
    assert r["suggested_expiry"] == "2027-02-28" and r["requires_confirmation"] and not r["ambiguous"]

def test_mfg_date_never_taken_as_expiry():
    r = analyse_ocr("MFD 15/06/2026")
    assert r["suggested_expiry"] is None and r["ambiguous"]

def test_unlabelled_and_multiple_are_ambiguous():
    assert analyse_ocr("12/05/2027 03/01/2026")["ambiguous"]
    assert analyse_ocr("EXP 12/05/2027 BEST BEFORE 12/06/2027")["ambiguous"]

def test_no_date_and_garbage():
    assert analyse_ocr("Parle-G 800g")["suggested_expiry"] is None
    assert find_dates("EXP 31/02/2027") == []  # impossible date rejected

def test_month_only_expiry_uses_month_end():
    c = find_dates("BEST BEFORE 02/2027")[0]
    assert c.value == date(2027, 2, 28) and c.month_only and c.label == "expiry"

def test_named_month():
    assert find_dates("USE BY 15 MAR 2027")[0].value == date(2027, 3, 15)

def test_validation():
    assert validate_expiry(date(2027, 1, 1), T) == []
    assert validate_expiry(date(2027, 1, 1), T, mfg=date(2027, 6, 1))
    assert validate_expiry(date(1995, 1, 1), T)

def test_policies_differ_per_distributor():
    e = date(2027, 3, 31)
    a = compute_window(e, Policy(90, 30)); b = compute_window(e, Policy(60, 15))
    assert a["return_cutoff"] == date(2027, 3, 1) and b["return_cutoff"] == date(2027, 3, 16)
    assert a["window_opens"] == date(2026, 12, 31)

def test_invalid_policy_and_states():
    with pytest.raises(ValueError): compute_window(T, Policy(10, 30))
    p = Policy(90, 30)
    assert return_state(date(2026, 11, 1), p, T) == "expired"
    assert return_state(date(2027, 1, 1), p, T) == "return_window_open"
    assert return_state(date(2026, 12, 10), p, T) == "return_window_missed"
    assert return_state(date(2028, 1, 1), p, T) == "not_yet_returnable"
    assert return_state(date(2028, 1, 1), None, T) == "no_policy"

def test_reminders_dates_dedupe_and_passed():
    rs = plan_reminders(1, date(2027, 3, 31), Policy(90, 30), 7, 15, ["email"], T)
    k = {r.kind: r for r in rs}
    assert k["return"].due == date(2027, 2, 22) and k["expiry"].due == date(2027, 3, 16)
    assert len({r.dedupe_key for r in rs}) == len(rs)
    late = plan_reminders(1, date(2026, 12, 5), Policy(90, 30), 7, 15, ["email"], T)
    assert all(r.already_passed and r.due == T for r in late)

from dataclasses import dataclass
from datetime import date, timedelta

@dataclass(frozen=True)
class Policy:
    window_open_days: int   # window opens this many days BEFORE expiry
    cutoff_days: int        # last acceptable return = this many days BEFORE expiry

def validate_policy(p: Policy) -> None:
    if p.cutoff_days < 0 or p.window_open_days < 0:
        raise ValueError("Policy days cannot be negative")
    if p.window_open_days < p.cutoff_days:
        raise ValueError("Window must open on or before the cutoff date")

def compute_window(expiry: date, p: Policy) -> dict:
    validate_policy(p)
    return {"window_opens": expiry - timedelta(days=p.window_open_days),
            "return_cutoff": expiry - timedelta(days=p.cutoff_days)}

def return_state(expiry: date, p: Policy | None, today: date) -> str:
    if expiry < today: return "expired"
    if p is None: return "no_policy"
    w = compute_window(expiry, p)
    if today > w["return_cutoff"]: return "return_window_missed"
    if today >= w["window_opens"]: return "return_window_open"
    return "not_yet_returnable"

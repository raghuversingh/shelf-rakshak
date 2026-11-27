from dataclasses import dataclass
from datetime import date, timedelta
from .returns import Policy, compute_window

@dataclass(frozen=True)
class Reminder:
    kind: str; channel: str; due: date; already_passed: bool; dedupe_key: str

def plan_reminders(batch_id, expiry: date, policy: Policy | None, return_days: int,
                   expiry_days: int, channels: list[str], today: date) -> list[Reminder]:
    targets = [("expiry", expiry - timedelta(days=expiry_days))]
    if policy:
        targets.append(("return", compute_window(expiry, policy)["return_cutoff"] - timedelta(days=return_days)))
    out = []
    for kind, due in targets:
        passed = due < today  # explicit: late reminders fire today and are flagged
        for ch in channels:
            out.append(Reminder(kind, ch, today if passed else due, passed, f"{batch_id}:{kind}:{ch}:{due.isoformat()}"))
    return out

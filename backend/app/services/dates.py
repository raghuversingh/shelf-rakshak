"""Pure date parsing/validation. No infrastructure imports."""
import calendar, re
from dataclasses import dataclass, asdict
from datetime import date

MONTHS = {m.lower(): i for i, m in enumerate(calendar.month_abbr) if m}
EXP_KEYS = ("exp", "expiry", "expires", "use by", "best before", "bb")
MFG_KEYS = ("mfg", "mfd", "manufactured", "pkd", "packed", "pack")
NUM = re.compile(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b")
MY = re.compile(r"(?<![\d/\-.])(\d{1,2})[/\-.](\d{4})(?![\d/\-.])")
NAMED = re.compile(r"\b(?:(\d{1,2})[\s\-]*)?([A-Za-z]{3})[A-Za-z]*[\s,\-./]*(\d{2,4})\b")

@dataclass
class Candidate:
    value: date
    raw: str
    label: str  # "expiry" | "manufacture" | "unlabeled"
    month_only: bool = False
    def to_dict(self):
        d = asdict(self); d["value"] = self.value.isoformat(); return d

def _year(y): return 2000 + y if y < 100 else y

def _make(d, m, y):
    try: return date(_year(y), m, d)
    except ValueError: return None

def _label(text, start):
    ctx = text[max(0, start - 14):start].lower()
    pos = {k: ctx.rfind(k) for k in EXP_KEYS + MFG_KEYS}
    best = max(pos, key=pos.get)
    if pos[best] < 0: return "unlabeled"
    return "expiry" if best in EXP_KEYS else "manufacture"

def find_dates(text: str) -> list[Candidate]:
    out, taken = [], []
    free = lambda s, e: all(e <= a or s >= b for a, b in taken)
    for m in NUM.finditer(text):
        v = _make(int(m[1]), int(m[2]), int(m[3]))
        if v: out.append(Candidate(v, m[0], _label(text, m.start()))); taken.append(m.span())
    for m in MY.finditer(text):
        if not free(*m.span()): continue
        mo, y = int(m[1]), int(m[2])
        if 1 <= mo <= 12:
            out.append(Candidate(date(y, mo, calendar.monthrange(y, mo)[1]), m[0], _label(text, m.start()), True)); taken.append(m.span())
    for m in NAMED.finditer(text):
        mo = MONTHS.get(m[2].lower())
        if not mo or not free(*m.span()): continue
        y = _year(int(m[3]))
        if m[1]:
            v, mon_only = _make(int(m[1]), mo, y), False
        else:
            v, mon_only = date(y, mo, calendar.monthrange(y, mo)[1]), True
        if v: out.append(Candidate(v, m[0].strip(), _label(text, m.start()), mon_only))
    return sorted(out, key=lambda c: c.value)

def analyse_ocr(text: str) -> dict:
    """Suggests only. Always requires_confirmation; never auto-accepts."""
    cands = find_dates(text)
    exp = [c for c in cands if c.label == "expiry"]
    if len(exp) == 1: sug, amb, why = exp[0], False, None
    elif not cands: sug, amb, why = None, True, "No date found"
    elif len(exp) > 1: sug, amb, why = None, True, "Multiple expiry-labelled dates"
    else: sug, amb, why = None, True, "Dates found but none labelled as expiry"
    return {"candidates": [c.to_dict() for c in cands],
            "suggested_expiry": sug.value.isoformat() if sug else None,
            "ambiguous": amb, "reason": why, "requires_confirmation": True}

def validate_expiry(expiry: date, today: date, mfg: date | None = None) -> list[str]:
    errs = []
    if expiry.year < 2000 or expiry.year > today.year + 10:
        errs.append("Expiry year is outside the plausible range")
    if mfg and expiry <= mfg:
        errs.append("Expiry must be after manufacture date")
    return errs

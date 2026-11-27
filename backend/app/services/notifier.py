"""Provider abstraction. Dev mode only records simulated sends; never claims delivery."""
from typing import Protocol
class NotificationProvider(Protocol):
    def send(self, channel: str, to: str | None, message: str) -> tuple[str, bool]: ...  # (status, simulated)
class DevProvider:
    def send(self, channel, to, message): return ("sent", True)  # simulated=True is recorded & shown in UI
def get_provider() -> NotificationProvider: return DevProvider()

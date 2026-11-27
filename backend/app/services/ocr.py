"""OCR abstraction: swap TesseractOCR for a Textract-backed class later."""
import io
from typing import Protocol
class OCRProvider(Protocol):
    def extract_text(self, image_bytes: bytes) -> str: ...
class TesseractOCR:
    def extract_text(self, image_bytes: bytes) -> str:
        import pytesseract; from PIL import Image
        return pytesseract.image_to_string(Image.open(io.BytesIO(image_bytes)))
def get_ocr() -> OCRProvider: return TesseractOCR()

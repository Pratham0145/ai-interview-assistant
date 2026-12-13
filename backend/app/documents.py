from io import BytesIO
from pathlib import Path

from docx import Document as DocxDocument
from fastapi import HTTPException, UploadFile
from pypdf import PdfReader

from .config import settings


SUPPORTED_SUFFIXES = {".pdf", ".docx", ".txt", ".md"}


async def extract_upload(upload: UploadFile, label: str) -> str:
    """Read a supported document and return plain text without storing the source file."""
    filename = upload.filename or "upload"
    suffix = Path(filename).suffix.lower()
    if suffix not in SUPPORTED_SUFFIXES:
        raise HTTPException(415, f"{label} must be a PDF, DOCX, TXT, or Markdown file.")

    payload = await upload.read()
    if not payload:
        raise HTTPException(422, f"{label} is empty.")
    if len(payload) > settings.max_upload_bytes:
        raise HTTPException(413, f"{label} exceeds the 8 MB upload limit.")

    try:
        if suffix == ".pdf":
            return "\n".join(page.extract_text() or "" for page in PdfReader(BytesIO(payload)).pages).strip()
        if suffix == ".docx":
            document = DocxDocument(BytesIO(payload))
            return "\n".join(paragraph.text for paragraph in document.paragraphs).strip()
        return payload.decode("utf-8", errors="replace").strip()
    except Exception as error:
        raise HTTPException(422, f"Could not read {label}. Upload an unlocked, text-based document.") from error

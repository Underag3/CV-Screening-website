import re
from pathlib import Path
from typing import Optional, Union
import pymupdf as fitz

from app.core.config import settings, TEMP_TEXT_DIR
from app.models.schemas import PDFExtractionResult


class PDFParserService:
    """High-performance PDF text extraction service powered by PyMuPDF (fitz)."""

    def __init__(self, min_text_chars: int = settings.MIN_TEXT_LENGTH_CHARS):
        self.min_text_chars = min_text_chars

    @staticmethod
    def normalize_extracted_text(raw_text: str) -> str:
        """
        Clean extracted text while preserving line breaks and section structure
        for accurate LLM comprehension.
        """
        if not raw_text:
            return ""
        # Normalize Windows/Mac line endings
        text = raw_text.replace("\r\n", "\n").replace("\r", "\n")
        # Remove null bytes or control characters except newline/tab
        text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
        # Collapse horizontal whitespace
        text = re.sub(r"[ \t]+", " ", text)
        # Collapse 3+ consecutive newlines into 2
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()

    def extract_from_file(
        self,
        file_path: Union[str, Path],
        save_audit_txt: bool = True,
    ) -> PDFExtractionResult:
        """
        Extract text from a local PDF file path and validate minimum readable length.
        """
        path = Path(file_path)
        flags = []

        if not path.exists() or not path.is_file():
            return PDFExtractionResult(
                success=False,
                file_path=str(path),
                file_name=path.name,
                error_message="File PDF tidak ditemukan di penyimpanan lokal.",
                flags=["CV_DOWNLOAD_FAILED"],
            )

        if path.stat().st_size == 0:
            return PDFExtractionResult(
                success=False,
                file_path=str(path),
                file_name=path.name,
                error_message="File PDF kosong (0 bytes).",
                flags=["CV_DOWNLOAD_FAILED"],
            )

        try:
            doc = fitz.open(str(path))
            page_count = len(doc)
            pages_text = []

            for page_index in range(page_count):
                page = doc.load_page(page_index)
                page_str = page.get_text("text")
                if page_str:
                    pages_text.append(page_str)

            doc.close()

            combined_text = self.normalize_extracted_text("\n\n".join(pages_text))
            char_count = len(combined_text)
            is_short = char_count < self.min_text_chars

            if is_short:
                flags.append("TEXT_TOO_SHORT")

            if save_audit_txt and combined_text:
                txt_filename = f"{path.stem}.txt"
                txt_path = TEMP_TEXT_DIR / txt_filename
                txt_path.write_text(combined_text, encoding="utf-8")

            return PDFExtractionResult(
                success=True,
                file_path=str(path),
                file_name=path.name,
                page_count=page_count,
                char_count=char_count,
                text=combined_text,
                is_text_too_short=is_short,
                flags=flags,
            )

        except Exception as exc:
            return PDFExtractionResult(
                success=False,
                file_path=str(path),
                file_name=path.name,
                error_message=f"Gagal membaca PDF: {str(exc)}",
                flags=["INVALID_CV_LINK"],
            )

    def extract_from_bytes(
        self,
        pdf_bytes: bytes,
        file_name: str = "uploaded_cv.pdf",
        save_audit_txt: bool = True,
    ) -> PDFExtractionResult:
        """
        Extract text directly from in-memory PDF bytes (e.g. FastAPI UploadFile).
        """
        flags = []
        if not pdf_bytes:
            return PDFExtractionResult(
                success=False,
                file_name=file_name,
                error_message="Byte stream PDF kosong.",
                flags=["MISSING_CV"],
            )

        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            page_count = len(doc)
            pages_text = []

            for page_index in range(page_count):
                page = doc.load_page(page_index)
                page_str = page.get_text("text")
                if page_str:
                    pages_text.append(page_str)

            doc.close()

            combined_text = self.normalize_extracted_text("\n\n".join(pages_text))
            char_count = len(combined_text)
            is_short = char_count < self.min_text_chars

            if is_short:
                flags.append("TEXT_TOO_SHORT")

            if save_audit_txt and combined_text:
                safe_stem = re.sub(r"[^a-zA-Z0-9_\-]", "_", Path(file_name).stem)
                txt_path = TEMP_TEXT_DIR / f"{safe_stem}.txt"
                txt_path.write_text(combined_text, encoding="utf-8")

            return PDFExtractionResult(
                success=True,
                file_name=file_name,
                page_count=page_count,
                char_count=char_count,
                text=combined_text,
                is_text_too_short=is_short,
                flags=flags,
            )

        except Exception as exc:
            return PDFExtractionResult(
                success=False,
                file_name=file_name,
                error_message=f"File bukan PDF yang valid atau korup: {str(exc)}",
                flags=["INVALID_CV_LINK"],
            )


pdf_parser_service = PDFParserService()

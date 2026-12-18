import re
import uuid
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import httpx

from app.core.config import settings, TEMP_CV_DIR
from app.models.schemas import DriveDownloadResult


class GoogleDriveService:
    """
    Service for inspecting and downloading PDFs from Google Drive file links
    and public Google Drive folder links.
    """

    FILE_ID_PATTERNS = [
        re.compile(r"/file/d/([a-zA-Z0-9_-]{15,})"),
        re.compile(r"id=([a-zA-Z0-9_-]{15,})"),
        re.compile(r"/d/([a-zA-Z0-9_-]{15,})"),
    ]

    FOLDER_ID_PATTERNS = [
        re.compile(r"/folders/([a-zA-Z0-9_-]{15,})"),
        re.compile(r"/drive/u/\d+/folders/([a-zA-Z0-9_-]{15,})"),
    ]

    @staticmethod
    def clean_url(raw_value: str) -> str:
        """Extract clean URL from string or HTML anchor."""
        if not raw_value:
            return ""
        val = str(raw_value).strip()
        if val.lower() in {"-", "tidak ada", "none", "null", "nan", "n/a", "na"}:
            return ""

        href_match = re.search(r'href=["\']([^"\']+)["\']', val, re.IGNORECASE)
        if href_match:
            return href_match.group(1).strip()

        url_match = re.search(r"https?://[^\s<>\"']+", val, re.IGNORECASE)
        if url_match:
            return url_match.group(0).strip()

        return val

    @classmethod
    def classify_drive_url(cls, raw_url: str) -> Tuple[str, Optional[str]]:
        """
        Classify URL into:
        - ('folder', folder_id)
        - ('file', file_id)
        - ('direct_url', url)
        - ('invalid', None)
        """
        url = cls.clean_url(raw_url)
        if not url or not url.lower().startswith(("http://", "https://")):
            return ("invalid", None)

        if "drive.google.com" in url.lower() or "docs.google.com" in url.lower():
            for pattern in cls.FOLDER_ID_PATTERNS:
                match = pattern.search(url)
                if match:
                    return ("folder", match.group(1))

            for pattern in cls.FILE_ID_PATTERNS:
                match = pattern.search(url)
                if match:
                    return ("file", match.group(1))

            return ("invalid", None)

        return ("direct_url", url)

    async def list_files_in_public_folder(
        self, folder_id: str
    ) -> List[Dict[str, str]]:
        """
        List files inside a public Google Drive folder.
        Uses Drive API v3 if GOOGLE_DRIVE_API_KEY is set, with automatic fallback
        to Google Drive's public `embeddedfolderview` endpoint (zero-auth required).
        Returns list of dicts: [{'id': ..., 'name': ...}, ...]
        """
        files: List[Dict[str, str]] = []

        async with httpx.AsyncClient(follow_redirects=True, timeout=25.0) as client:
            # 1. Try Google Drive API v3 if key is available
            if settings.GOOGLE_DRIVE_API_KEY:
                api_url = "https://www.googleapis.com/drive/v3/files"
                params = {
                    "q": f"'{folder_id}' in parents and trashed = false",
                    "key": settings.GOOGLE_DRIVE_API_KEY,
                    "fields": "files(id, name, mimeType)",
                    "pageSize": 100,
                }
                try:
                    resp = await client.get(api_url, params=params)
                    if resp.status_code == 200:
                        data = resp.json()
                        for item in data.get("files", []):
                            mime = item.get("mimeType", "")
                            name = item.get("name", "")
                            if "pdf" in mime.lower() or name.lower().endswith(".pdf"):
                                files.append({"id": item["id"], "name": name})
                        if files:
                            return files
                except Exception:
                    pass

            # 2. Fallback: Parse public embeddedfolderview HTML
            embed_url = f"https://drive.google.com/embeddedfolderview?id={folder_id}#list"
            try:
                resp = await client.get(
                    embed_url,
                    headers={
                        "User-Agent": (
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                            "AppleWebKit/537.36 (KHTML, like Gecko) "
                            "Chrome/125.0.0.0 Safari/537.36"
                        )
                    },
                )
                if resp.status_code == 200:
                    html = resp.text
                    # Match entry blocks in embeddedfolderview
                    # Pattern 1: id="entry-<FILE_ID>" ... <div class="flip-entry-title">FILENAME</div>
                    entry_pattern = re.compile(
                        r'id="entry-([a-zA-Z0-9_-]{15,})".*?<div class="flip-entry-title">([^<]+)</div>',
                        re.DOTALL,
                    )
                    for match in entry_pattern.finditer(html):
                        f_id, f_name = match.group(1), match.group(2).strip()
                        files.append({"id": f_id, "name": f_name})

                    # Pattern 2 fallback: any /file/d/<ID> links if pattern 1 didn't match
                    if not files:
                        seen_ids = set()
                        for match in re.finditer(
                            r"/file/d/([a-zA-Z0-9_-]{15,})", html
                        ):
                            f_id = match.group(1)
                            if f_id not in seen_ids:
                                seen_ids.add(f_id)
                                files.append(
                                    {"id": f_id, "name": f"cv_{f_id[:8]}.pdf"}
                                )
            except Exception:
                pass

        return files

    async def download_file_by_id(
        self,
        file_id: str,
        filename_prefix: str = "candidate",
        original_url: str = "",
    ) -> DriveDownloadResult:
        """
        Download a single PDF file from Google Drive by file_id.
        Verifies %PDF magic header and detects restricted access permissions.
        """
        download_url = f"https://drive.google.com/uc?export=download&id={file_id}"
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/125.0.0.0 Safari/537.36"
            )
        }

        try:
            async with httpx.AsyncClient(
                follow_redirects=True, timeout=30.0, headers=headers
            ) as client:
                response = await client.get(download_url)

                # Check if redirected to Google Sign-In (Private / Locked file)
                final_url_str = str(response.url).lower()
                if (
                    "accounts.google.com" in final_url_str
                    or "servicelogin" in final_url_str
                    or response.status_code in (401, 403)
                ):
                    return DriveDownloadResult(
                        success=False,
                        original_url=original_url or download_url,
                        file_id=file_id,
                        flags=["ACCESS_DENIED", "CV_DOWNLOAD_FAILED"],
                        error_message="Akses file Google Drive terkunci (belum diset 'Anyone with the link').",
                    )

                content = response.content

                # Handle Google Drive large file / virus scan warning confirmation page
                if not content.startswith(b"%PDF-") and b"confirm=" in content:
                    confirm_match = re.search(
                        rb'confirm=([0-9A-Za-z_-]+)', content
                    )
                    confirm_token = (
                        confirm_match.group(1).decode("utf-8")
                        if confirm_match
                        else "t"
                    )
                    confirm_url = f"https://drive.usercontent.google.com/download?id={file_id}&export=download&confirm={confirm_token}"
                    response = await client.get(confirm_url)
                    content = response.content

                # Check if still HTML instead of PDF
                if not content.startswith(b"%PDF-"):
                    # Try drive.usercontent.google.com directly
                    alt_url = f"https://drive.usercontent.google.com/download?id={file_id}&export=download&confirm=t"
                    alt_resp = await client.get(alt_url)
                    if alt_resp.content.startswith(b"%PDF-"):
                        response = alt_resp
                        content = alt_resp.content

                if not content.startswith(b"%PDF-"):
                    text_preview = content[:500].decode("utf-8", errors="ignore").lower()
                    if "sign in" in text_preview or "access denied" in text_preview or "permission" in text_preview:
                        return DriveDownloadResult(
                            success=False,
                            original_url=original_url or download_url,
                            file_id=file_id,
                            flags=["ACCESS_DENIED", "CV_DOWNLOAD_FAILED"],
                            error_message="Izin akses Google Drive dibatasi (Private).",
                        )
                    return DriveDownloadResult(
                        success=False,
                        original_url=original_url or download_url,
                        file_id=file_id,
                        flags=["CV_DOWNLOAD_FAILED"],
                        error_message="File yang diunduh bukan format PDF yang valid.",
                    )

                # Extract filename from Content-Disposition if available
                cd_header = response.headers.get("content-disposition", "")
                fname_match = re.search(r'filename\*?=["\']?(?:UTF-8\'\')?([^"\';]+)', cd_header)
                if fname_match:
                    raw_name = fname_match.group(1).strip()
                else:
                    raw_name = f"{filename_prefix}_{file_id[:8]}.pdf"

                safe_name = re.sub(r"[^a-zA-Z0-9_.\-]", "_", raw_name)
                if not safe_name.lower().endswith(".pdf"):
                    safe_name += ".pdf"

                unique_prefix = uuid.uuid4().hex[:6]
                local_path = TEMP_CV_DIR / f"{unique_prefix}_{safe_name}"
                local_path.write_bytes(content)

                return DriveDownloadResult(
                    success=True,
                    original_url=original_url or download_url,
                    file_id=file_id,
                    local_file_path=str(local_path),
                    file_name=safe_name,
                    flags=[],
                )

        except Exception as exc:
            return DriveDownloadResult(
                success=False,
                original_url=original_url or download_url,
                file_id=file_id,
                flags=["CV_DOWNLOAD_FAILED"],
                error_message=f"Gagal mengunduh dari Google Drive: {str(exc)}",
            )

    async def download_from_url(
        self,
        raw_url: str,
        filename_prefix: str = "candidate",
        auto_traverse_folder: bool = True,
    ) -> DriveDownloadResult:
        """
        Smart downloader for a single candidate's CV link:
        - If it's a Google Drive file link -> downloads it directly.
        - If it's a Google Drive folder link -> adds flag `CV_LINK_IS_FOLDER`, and if
          `auto_traverse_folder=True`, inspects the folder and downloads the first PDF inside!
        - If it's a direct HTTP PDF link -> downloads and verifies %PDF header.
        """
        url_type, identifier = self.classify_drive_url(raw_url)

        if url_type == "invalid" or not identifier:
            return DriveDownloadResult(
                success=False,
                original_url=raw_url,
                flags=["INVALID_CV_LINK"],
                error_message="Format URL CV tidak valid atau kosong.",
            )

        if url_type == "file":
            return await self.download_file_by_id(
                file_id=identifier,
                filename_prefix=filename_prefix,
                original_url=raw_url,
            )

        if url_type == "folder":
            flags = ["CV_LINK_IS_FOLDER"]
            if not auto_traverse_folder:
                return DriveDownloadResult(
                    success=False,
                    original_url=raw_url,
                    file_id=identifier,
                    is_folder=True,
                    flags=flags,
                    error_message="Kandidat mengirimkan link Folder Google Drive, bukan link File langsung.",
                )

            # Attempt to find PDF inside the folder automatically
            folder_files = await self.list_files_in_public_folder(identifier)
            pdf_candidates = [
                f for f in folder_files if f["name"].lower().endswith(".pdf")
            ] or folder_files

            if not pdf_candidates:
                return DriveDownloadResult(
                    success=False,
                    original_url=raw_url,
                    file_id=identifier,
                    is_folder=True,
                    flags=flags + ["CV_DOWNLOAD_FAILED"],
                    error_message="Link berupa Folder Google Drive dan tidak ditemukan file PDF yang dapat diakses di dalamnya.",
                )

            first_file = pdf_candidates[0]
            dl_result = await self.download_file_by_id(
                file_id=first_file["id"],
                filename_prefix=filename_prefix,
                original_url=raw_url,
            )
            dl_result.is_folder = True
            for flg in flags:
                if flg not in dl_result.flags:
                    dl_result.flags.insert(0, flg)
            return dl_result

        # Direct non-Drive PDF URL
        try:
            async with httpx.AsyncClient(follow_redirects=True, timeout=25.0) as client:
                resp = await client.get(identifier)
                if resp.status_code == 200 and resp.content.startswith(b"%PDF-"):
                    safe_name = f"{filename_prefix}_{uuid.uuid4().hex[:6]}.pdf"
                    local_path = TEMP_CV_DIR / safe_name
                    local_path.write_bytes(resp.content)
                    return DriveDownloadResult(
                        success=True,
                        original_url=raw_url,
                        local_file_path=str(local_path),
                        file_name=safe_name,
                    )
                return DriveDownloadResult(
                    success=False,
                    original_url=raw_url,
                    flags=["CV_DOWNLOAD_FAILED"],
                    error_message=f"URL tidak mengembalikan file PDF valid (HTTP {resp.status_code}).",
                )
        except Exception as exc:
            return DriveDownloadResult(
                success=False,
                original_url=raw_url,
                flags=["CV_DOWNLOAD_FAILED"],
                error_message=f"Gagal mengunduh URL CV: {str(exc)}",
            )


drive_service = GoogleDriveService()

import io
import re
from typing import Dict, List, Optional, Tuple
import httpx
import pandas as pd

from app.models.schemas import CandidateMetadataInput
from app.services.drive_service import drive_service


class SpreadsheetIngestionService:
    """
    Service for parsing applicant rows from Excel (.xlsx), CSV (.csv),
    or live public Google Sheets URLs with intelligent regex column mapping.
    """

    COLUMN_CANDIDATES: Dict[str, List[str]] = {
        "nama_lengkap": [
            "Nama Lengkap",
            "Nama",
            "Full Name",
            "Candidate Name",
            "Nama Peserta",
            "Nama Pelamar",
        ],
        "nomor_whatsapp": [
            "Nomor WhatsApp",
            "No WhatsApp",
            "No. WhatsApp",
            "Nomor WA",
            "No HP",
            "Nomor Telepon",
            "Phone",
            "Phone Number",
            "WhatsApp",
        ],
        "email": [
            "Email",
            "Email Address",
            "Alamat Email",
            "E-mail",
        ],
        "pendidikan": [
            "Pendidikan",
            "Pendidikan Terakhir",
            "Jenjang Pendidikan",
            "Education",
            "Degree",
        ],
        "jurusan_angkatan": [
            "Jurusan dan Angkatan",
            "Jurusan / Angkatan",
            "Jurusan",
            "Program Studi",
            "Major",
        ],
        "asal_instansi": [
            "Asal Instansi",
            "Instansi",
            "Universitas",
            "Asal Universitas",
            "Kampus",
            "University",
            "Institution",
            "Sekolah",
        ],
        "instagram": [
            "Instagram",
            "Username Instagram",
            "Akun Instagram",
            "Link Instagram",
            "IG",
        ],
        "pilihan_divisi_pertama": [
            "Pilihan Divisi Pertama",
            "Pilihan Divisi 1",
            "Divisi Pertama",
            "Divisi 1",
            "Pilihan Divisi",
            "Divisi",
            "Division",
        ],
        "pilihan_posisi_pertama": [
            "Pilihan Posisi Pertama",
            "Pilihan Posisi 1",
            "Posisi Pertama",
            "Posisi 1",
            "Posisi",
            "Position",
            "Role",
            "Jabatan",
        ],
        "pilihan_divisi_kedua": [
            "Pilihan Divisi Kedua",
            "Pilihan Divisi 2",
            "Divisi Kedua",
            "Divisi 2",
        ],
        "pilihan_posisi_kedua": [
            "Pilihan Posisi Kedua",
            "Pilihan Posisi 2",
            "Posisi Kedua",
            "Posisi 2",
        ],
        "link_cv": [
            "Link CV",
            "URL CV",
            "CV",
            "File CV",
            "Upload CV",
            "Tautan CV",
            "Curriculum Vitae",
            "Resume Link",
            "Resume",
        ],
        "link_portofolio": [
            "Link Portofolio",
            "Portofolio",
            "Portfolio",
            "URL Portofolio",
            "Portfolio Link",
            "Tautan Portofolio",
        ],
    }

    SUBSTRING_FALLBACKS: Dict[str, List[str]] = {
        "nama_lengkap": ["nama lengkap", "full name", "nama peserta", "nama pelamar"],
        "nomor_whatsapp": ["whatsapp", "nomor hp", "no hp", "telepon", "phone"],
        "email": ["email"],
        "pendidikan": ["pendidikan", "education"],
        "jurusan_angkatan": ["jurusan", "program studi", "major"],
        "asal_instansi": ["instansi", "universitas", "kampus", "sekolah", "university"],
        "instagram": ["instagram"],
        "pilihan_divisi_pertama": ["divisi pertama", "divisi 1", "pilihan divisi"],
        "pilihan_posisi_pertama": ["posisi pertama", "posisi 1", "pilihan posisi"],
        "pilihan_divisi_kedua": ["divisi kedua", "divisi 2"],
        "pilihan_posisi_kedua": ["posisi kedua", "posisi 2"],
        "link_cv": ["link cv", "upload cv", "file cv", "tautan cv", "curriculum vitae", "resume"],
        "link_portofolio": ["portofolio", "portfolio"],
    }

    ADMIN_PROOF_KEYWORDS = ["bukti", "twibbon", "follow", "share", "poster", "story", "screenshot"]
    EXCLUDE_ADMIN_PROOF_KEYWORDS = ["link cv", "upload cv", "portofolio", "portfolio", "username instagram"]

    @staticmethod
    def normalize_col_name(col: str) -> str:
        s = str(col).replace("\n", " ").replace("\r", " ")
        s = re.sub(r"\s+", " ", s)
        return s.strip()

    @classmethod
    def make_unique_columns(cls, columns: List[str]) -> List[str]:
        seen: Dict[str, int] = {}
        unique_cols: List[str] = []
        for col in columns:
            norm = cls.normalize_col_name(col)
            if norm not in seen:
                seen[norm] = 1
                unique_cols.append(norm)
            else:
                seen[norm] += 1
                unique_cols.append(f"{norm} {seen[norm]}")
        return unique_cols

    @staticmethod
    def clean_cell(val) -> str:
        if pd.isna(val):
            return ""
        s = str(val).replace("\n", " ").replace("\r", " ")
        s = re.sub(r"\s+", " ", s).strip()
        if s.lower() in {"nan", "none", "null"}:
            return ""
        return s

    @classmethod
    def is_blank(cls, val) -> bool:
        cleaned = cls.clean_cell(val).lower()
        return cleaned in {"", "-", "tidak ada", "none", "null", "nan", "n/a", "na"}

    @classmethod
    def find_best_column(
        cls,
        df: pd.DataFrame,
        field_key: str,
        used_columns: set,
    ) -> Optional[str]:
        candidates = cls.COLUMN_CANDIDATES.get(field_key, [])
        norm_map = {cls.normalize_col_name(c).lower(): c for c in df.columns}

        # 1. Exact priority match
        for cand in candidates:
            cand_lower = cls.normalize_col_name(cand).lower()
            if cand_lower in norm_map:
                col_name = norm_map[cand_lower]
                if col_name not in used_columns:
                    non_blank = df[col_name].apply(lambda x: not cls.is_blank(x)).sum()
                    if int(non_blank) > 0:
                        return col_name

        # 2. Substring fallback match for verbose Google Form headers
        substrings = cls.SUBSTRING_FALLBACKS.get(field_key, [])
        for col in df.columns:
            if col in used_columns:
                continue
            col_lower = cls.normalize_col_name(col).lower()
            if any(sub in col_lower for sub in substrings):
                non_blank = df[col].apply(lambda x: not cls.is_blank(x)).sum()
                if int(non_blank) > 0:
                    return col

        return None

    @classmethod
    def parse_dataframe_to_candidates(
        cls,
        df: pd.DataFrame,
        admin_proof_required: bool = False,
    ) -> Tuple[List[CandidateMetadataInput], Dict[str, Optional[str]]]:
        """
        Clean DataFrame, map columns automatically, and return list of
        CandidateMetadataInput along with the detected column mapping dictionary.
        """
        if df.empty:
            return [], {}

        working_df = df.copy()
        working_df.columns = cls.make_unique_columns(list(working_df.columns))

        used_cols: set = set()
        col_mapping: Dict[str, Optional[str]] = {}

        for field_key in cls.COLUMN_CANDIDATES.keys():
            matched_col = cls.find_best_column(working_df, field_key, used_cols)
            col_mapping[field_key] = matched_col
            if matched_col:
                used_cols.add(matched_col)

        # Detect administrative proof columns if required
        proof_cols: List[str] = []
        if admin_proof_required:
            for col in working_df.columns:
                if col in used_cols:
                    continue
                col_lower = col.lower()
                has_proof_kw = any(kw in col_lower for kw in cls.ADMIN_PROOF_KEYWORDS)
                has_excl_kw = any(kw in col_lower for kw in cls.EXCLUDE_ADMIN_PROOF_KEYWORDS)
                if has_proof_kw and not has_excl_kw:
                    proof_cols.append(col)

        candidates: List[CandidateMetadataInput] = []

        for idx, row in working_df.iterrows():
            def get_val(f_key: str, is_url_field: bool = False) -> str:
                c_name = col_mapping.get(f_key)
                if not c_name:
                    return ""
                raw_v = row.get(c_name, "")
                if is_url_field:
                    return drive_service.clean_url(cls.clean_cell(raw_v))
                return cls.clean_cell(raw_v)

            nama = get_val("nama_lengkap")
            link_cv = get_val("link_cv", is_url_field=True)
            email = get_val("email")

            # Skip completely empty rows
            if cls.is_blank(nama) and cls.is_blank(link_cv) and cls.is_blank(email):
                continue

            proof_ok = True
            if admin_proof_required and proof_cols:
                for p_col in proof_cols:
                    if cls.is_blank(row.get(p_col, "")):
                        proof_ok = False
                        break

            candidates.append(
                CandidateMetadataInput(
                    no=len(candidates) + 1,
                    nama_lengkap=nama or f"Kandidat #{len(candidates) + 1}",
                    nomor_whatsapp=get_val("nomor_whatsapp"),
                    email=email,
                    pendidikan=get_val("pendidikan"),
                    jurusan_angkatan=get_val("jurusan_angkatan"),
                    asal_instansi=get_val("asal_instansi"),
                    instagram=get_val("instagram"),
                    pilihan_divisi_pertama=get_val("pilihan_divisi_pertama"),
                    pilihan_posisi_pertama=get_val("pilihan_posisi_pertama"),
                    pilihan_divisi_kedua=get_val("pilihan_divisi_kedua"),
                    pilihan_posisi_kedua=get_val("pilihan_posisi_kedua"),
                    link_cv=link_cv,
                    link_portofolio=get_val("link_portofolio", is_url_field=True),
                    admin_proof_present=proof_ok,
                )
            )

        return candidates, col_mapping

    @classmethod
    def load_from_bytes(
        cls,
        file_bytes: bytes,
        file_name: str,
        admin_proof_required: bool = False,
    ) -> Tuple[List[CandidateMetadataInput], Dict[str, Optional[str]]]:
        """Parse uploaded .xlsx or .csv file bytes into CandidateMetadataInput list."""
        lower_name = file_name.lower()
        if lower_name.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(file_bytes), dtype=str)
        elif lower_name.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(file_bytes), dtype=str)
        else:
            raise ValueError("Format file harus .xlsx atau .csv")

        return cls.parse_dataframe_to_candidates(
            df=df, admin_proof_required=admin_proof_required
        )

    @classmethod
    async def load_from_google_sheets_url(
        cls,
        spreadsheet_url: str,
        admin_proof_required: bool = False,
    ) -> Tuple[List[CandidateMetadataInput], Dict[str, Optional[str]]]:
        """
        Download a public Google Sheets spreadsheet as XLSX/CSV and parse all applicant rows.
        """
        sheet_match = re.search(
            r"/spreadsheets/d/([a-zA-Z0-9_-]{15,})", spreadsheet_url
        )
        if not sheet_match:
            raise ValueError(
                "URL Google Sheets tidak valid. Pastikan berformat https://docs.google.com/spreadsheets/d/<ID>/..."
            )

        sheet_id = sheet_match.group(1)
        gid_match = re.search(r"[#?&]gid=(\d+)", spreadsheet_url)
        gid_param = f"&gid={gid_match.group(1)}" if gid_match else ""

        export_url = (
            f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=xlsx{gid_param}"
        )

        async with httpx.AsyncClient(follow_redirects=True, timeout=30.0) as client:
            resp = await client.get(export_url)
            if resp.status_code != 200 or b"accounts.google.com" in resp.content[:600]:
                raise ValueError(
                    "Gagal mengakses Google Sheets. Pastikan izin sharing sudah diset 'Anyone with the link can view'."
                )

            df = pd.read_excel(io.BytesIO(resp.content), dtype=str)
            return cls.parse_dataframe_to_candidates(
                df=df, admin_proof_required=admin_proof_required
            )


spreadsheet_service = SpreadsheetIngestionService()

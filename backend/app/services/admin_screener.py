from typing import List, Optional, Tuple
from app.core.config import settings
from app.models.schemas import (
    AdminStatus,
    CandidateMetadataInput,
    JobCriteria,
    PDFExtractionResult,
)


class AdminScreenerService:
    """
    Tier 1: Rule-based Administrative Screening & Exception Flagging Engine.
    Maintains full backward compatibility with legacy flag definitions while
    supporting direct PDF uploads and Google Drive folder ingestion.
    """

    CRITICAL_FLAGS = {
        "MISSING_REQUIRED_DATA",
        "MISSING_CV",
        "INVALID_CV_LINK",
        "MISSING_ADMIN_PROOF",
        "CV_DOWNLOAD_FAILED",
        "ACCESS_DENIED",
    }

    CHECK_FLAGS = {
        "CV_LINK_IS_FOLDER",
        "MISSING_PORTFOLIO_FOR_CREATIVE",
        "TEXT_TOO_SHORT",
    }

    @staticmethod
    def is_blank(value: Optional[str]) -> bool:
        if value is None:
            return True
        cleaned = str(value).strip().lower()
        return cleaned in {"", "-", "tidak ada", "none", "null", "nan", "n/a", "na"}

    @classmethod
    def is_creative_role(
        cls,
        job_criteria: JobCriteria,
        metadata: Optional[CandidateMetadataInput] = None,
    ) -> bool:
        if job_criteria.requires_portfolio:
            return True

        creative_keywords = [d.lower() for d in settings.CREATIVE_DIVISIONS]
        fields_to_check = [
            job_criteria.title or "",
            job_criteria.division or "",
        ]
        if metadata:
            fields_to_check.extend(
                [
                    metadata.pilihan_divisi_pertama or "",
                    metadata.pilihan_posisi_pertama or "",
                    metadata.pilihan_divisi_kedua or "",
                    metadata.pilihan_posisi_kedua or "",
                ]
            )

        for field_val in fields_to_check:
            val_lower = field_val.strip().lower()
            if any(kw in val_lower for kw in creative_keywords):
                return True
        return False

    @classmethod
    def evaluate_admin_compliance(
        cls,
        job_criteria: JobCriteria,
        extraction_result: Optional[PDFExtractionResult] = None,
        metadata: Optional[CandidateMetadataInput] = None,
        initial_flags: Optional[List[str]] = None,
        strict_form_validation: bool = False,
        portfolio_url: str = "",
    ) -> Tuple[AdminStatus, List[str], str]:
        """
        Evaluate administrative compliance and return:
        (AdminStatus, deduplicated_flags_list, semicolon_joined_flag_string)
        """
        flags: List[str] = []

        def add_flag(flg: str) -> None:
            if flg and flg not in flags:
                flags.append(flg)

        if initial_flags:
            for flg in initial_flags:
                add_flag(flg)

        # 1. Check required form metadata if strict_form_validation is enabled (Spreadsheet mode)
        if strict_form_validation and metadata is not None:
            required_values = [
                metadata.nama_lengkap,
                metadata.nomor_whatsapp,
                metadata.email,
                metadata.pendidikan,
                metadata.asal_instansi,
                metadata.pilihan_divisi_pertama,
            ]
            if any(cls.is_blank(v) for v in required_values):
                add_flag("MISSING_REQUIRED_DATA")

            if not metadata.admin_proof_present:
                add_flag("MISSING_ADMIN_PROOF")

        # 2. Check Portfolio for creative divisions/roles
        effective_portfolio = portfolio_url or (
            metadata.link_portofolio if metadata else ""
        )
        if cls.is_creative_role(job_criteria, metadata) and cls.is_blank(
            effective_portfolio
        ):
            add_flag("MISSING_PORTFOLIO_FOR_CREATIVE")

        # 3. Incorporate PDF Extraction flags
        if extraction_result is not None:
            for flg in extraction_result.flags:
                add_flag(flg)
            if not extraction_result.success and not any(
                f in flags
                for f in ("CV_DOWNLOAD_FAILED", "ACCESS_DENIED", "INVALID_CV_LINK", "MISSING_CV")
            ):
                add_flag("CV_DOWNLOAD_FAILED")

        # 4. Determine Final AdminStatus
        if any(f in cls.CRITICAL_FLAGS for f in flags):
            status = AdminStatus.INCOMPLETE
        elif any(f in cls.CHECK_FLAGS for f in flags):
            status = AdminStatus.NEEDS_CHECK
        else:
            status = AdminStatus.COMPLETE

        flag_str = "; ".join(flags)
        return status, flags, flag_str


admin_screener_service = AdminScreenerService()

import asyncio
import io
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from app.core.config import BATCH_STORAGE_DIR, settings
from app.models.schemas import (
    AdminStatus,
    BatchIngestionMode,
    BatchJobResponse,
    BatchJobState,
    BatchJobSummaryStats,
    CandidateMetadataInput,
    CandidateScreeningResult,
    JobCriteria,
    PDFExtractionResult,
    ReviewerUpdateRequest,
    Verdict,
)
from app.services.drive_service import drive_service
from app.services.excel_exporter import excel_exporter_service
from app.services.gemini_screener import gemini_screener_service
from app.services.pdf_parser import pdf_parser_service


class BatchScreeningService:
    """
    Asynchronous Batch Screening Controller supporting 3 Ingestion Modes:
    - Mode A: Multi-PDF / ZIP archive upload
    - Mode B: Google Drive Public Folder URL
    - Mode C: Spreadsheet (.xlsx / .csv) or Live Google Sheets URL
    """

    def __init__(self) -> None:
        self._jobs: Dict[str, BatchJobResponse] = {}
        self._load_persisted_jobs()

    def _load_persisted_jobs(self) -> None:
        """Load saved batch jobs from disk on startup."""
        for json_file in BATCH_STORAGE_DIR.glob("batch_*.json"):
            try:
                raw = json_file.read_text(encoding="utf-8")
                job = BatchJobResponse.model_validate_json(raw)
                self._jobs[job.batch_id] = job
            except Exception:
                continue

    def _persist_job(self, job: BatchJobResponse) -> None:
        """Persist batch job state to disk as JSON."""
        try:
            target = BATCH_STORAGE_DIR / f"{job.batch_id}.json"
            target.write_text(job.model_dump_json(indent=2), encoding="utf-8")
        except Exception:
            pass

    @staticmethod
    def recalculate_stats(job: BatchJobResponse) -> None:
        total = job.stats.total_candidates
        processed = len(job.results)
        job.stats.processed_candidates = processed
        job.progress_percent = (
            round((processed / total) * 100.0, 1) if total > 0 else 100.0
        )

        shortlisted = sum(
            1 for r in job.results if r.verdict == Verdict.SHORTLIST
        )
        considered = sum(
            1 for r in job.results if r.verdict == Verdict.CONSIDER
        )
        rejected = sum(1 for r in job.results if r.verdict == Verdict.REJECT)
        admin_flagged = sum(
            1 for r in job.results if r.verdict == Verdict.ADMIN_FLAGGED
        )

        scored_candidates = [
            r.overall_score
            for r in job.results
            if r.verdict != Verdict.ADMIN_FLAGGED and r.overall_score > 0
        ]
        avg_score = (
            round(sum(scored_candidates) / len(scored_candidates), 2)
            if scored_candidates
            else 0.0
        )

        job.stats.shortlisted_count = shortlisted
        job.stats.considered_count = considered
        job.stats.rejected_count = rejected
        job.stats.admin_flagged_count = admin_flagged
        job.stats.average_score = avg_score

    @staticmethod
    def unpack_uploaded_files(
        files: List[Tuple[str, bytes]]
    ) -> List[Tuple[str, bytes]]:
        """
        Expand any .zip archives into individual (pdf_filename, pdf_bytes) entries.
        """
        expanded: List[Tuple[str, bytes]] = []
        for fname, fbytes in files:
            lower = fname.lower()
            if lower.endswith(".zip"):
                try:
                    with zipfile.ZipFile(io.BytesIO(fbytes)) as zf:
                        for info in zf.infolist():
                            if info.is_dir():
                                continue
                            inner_name = Path(info.filename).name
                            if (
                                inner_name.startswith(".")
                                or "__MACOSX" in info.filename
                                or not inner_name.lower().endswith(".pdf")
                            ):
                                continue
                            expanded.append((inner_name, zf.read(info.filename)))
                except Exception:
                    expanded.append((fname, b""))
            elif lower.endswith(".pdf"):
                expanded.append((fname, fbytes))
        return expanded

    def create_batch_job(
        self,
        mode: BatchIngestionMode,
        job_criteria: JobCriteria,
        total_items: int,
        knockout_on_admin_failure: bool = True,
        strict_form_validation: bool = False,
        concurrency: int = settings.MAX_CONCURRENT_GEMINI_TASKS,
    ) -> BatchJobResponse:
        batch_id = f"batch_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
        job = BatchJobResponse(
            batch_id=batch_id,
            mode=mode,
            state=BatchJobState.QUEUED,
            job_criteria=job_criteria,
            knockout_on_admin_failure=knockout_on_admin_failure,
            strict_form_validation=strict_form_validation,
            concurrency=max(1, min(concurrency, 10)),
            created_at=datetime.now(timezone.utc).isoformat(),
            stats=BatchJobSummaryStats(total_candidates=total_items),
        )
        self._jobs[batch_id] = job
        self._persist_job(job)
        return job

    def get_batch_job(self, batch_id: str) -> Optional[BatchJobResponse]:
        return self._jobs.get(batch_id)

    def list_batch_jobs(self) -> List[BatchJobResponse]:
        return sorted(
            self._jobs.values(), key=lambda j: j.created_at, reverse=True
        )

    async def run_mode_a_files_batch(
        self,
        batch_id: str,
        pdf_items: List[Tuple[str, bytes]],
        api_key_override: Optional[str] = None,
        model_override: Optional[str] = None,
    ) -> BatchJobResponse:
        """Execute Mode A (Multi-PDF / ZIP) batch screening."""
        job = self._jobs[batch_id]
        job.state = BatchJobState.PROCESSING
        self._persist_job(job)

        semaphore = asyncio.Semaphore(job.concurrency)
        lock = asyncio.Lock()

        async def process_one(index: int, file_name: str, pdf_bytes: bytes) -> None:
            async with semaphore:
                job.current_item_label = f"Memproses {file_name} ({index}/{len(pdf_items)})"
                extraction = pdf_parser_service.extract_from_bytes(
                    pdf_bytes=pdf_bytes, file_name=file_name
                )
                meta = CandidateMetadataInput(no=index)
                try:
                    res = await gemini_screener_service.screen_from_extraction(
                        extraction=extraction,
                        job_criteria=job.job_criteria,
                        metadata=meta,
                        knockout_on_admin_failure=job.knockout_on_admin_failure,
                        api_key_override=api_key_override,
                        model_override=model_override,
                    )
                except Exception as exc:
                    res = CandidateScreeningResult(
                        candidate_id=f"cand_{uuid.uuid4().hex[:10]}",
                        no=index,
                        candidate_name=file_name.replace(".pdf", ""),
                        source_file_name=file_name,
                        admin_status=AdminStatus.NEEDS_CHECK,
                        flags=["AI_EVALUATION_ERROR"],
                        flag_string="AI_EVALUATION_ERROR",
                        verdict=Verdict.ADMIN_FLAGGED,
                        verdict_label=Verdict.ADMIN_FLAGGED.label_id,
                        summary=f"Gagal evaluasi AI: {str(exc)}",
                    )

                async with lock:
                    job.results.append(res)
                    self.recalculate_stats(job)
                    self._persist_job(job)

        await asyncio.gather(
            *(
                process_one(idx, fname, fbytes)
                for idx, (fname, fbytes) in enumerate(pdf_items, start=1)
            )
        )

        # Sort results by No or Score
        job.results.sort(key=lambda r: (r.no or 999999))
        job.state = BatchJobState.COMPLETED
        job.completed_at = datetime.now(timezone.utc).isoformat()
        job.current_item_label = "Selesai"

        try:
            export_path = excel_exporter_service.export_batch_to_excel(job)
            job.export_file_name = export_path.name
        except Exception:
            pass

        self._persist_job(job)
        return job

    async def run_mode_b_drive_folder_batch(
        self,
        batch_id: str,
        folder_url: str,
        api_key_override: Optional[str] = None,
        model_override: Optional[str] = None,
    ) -> BatchJobResponse:
        """Execute Mode B (Google Drive Folder) batch screening."""
        job = self._jobs[batch_id]
        job.state = BatchJobState.PROCESSING
        job.current_item_label = "Menginspeksi folder Google Drive..."
        self._persist_job(job)

        url_type, identifier = drive_service.classify_drive_url(folder_url)
        if url_type == "file" and identifier:
            folder_files = [{"id": identifier, "name": f"cv_{identifier[:8]}.pdf"}]
        elif url_type == "folder" and identifier:
            folder_files = await drive_service.list_files_in_public_folder(identifier)
        else:
            job.state = BatchJobState.FAILED
            job.error_message = "URL Folder Google Drive tidak valid."
            self._persist_job(job)
            return job

        if not folder_files:
            job.state = BatchJobState.FAILED
            job.error_message = (
                "Tidak ditemukan file PDF yang dapat diakses di dalam folder Google Drive tersebut. "
                "Pastikan izin folder sudah 'Anyone with the link'."
            )
            self._persist_job(job)
            return job

        job.stats.total_candidates = len(folder_files)
        self._persist_job(job)

        semaphore = asyncio.Semaphore(job.concurrency)
        lock = asyncio.Lock()

        async def process_drive_file(index: int, f_info: Dict[str, str]) -> None:
            async with semaphore:
                f_id = f_info["id"]
                f_name = f_info.get("name", f"cv_{index}.pdf")
                file_url = f"https://drive.google.com/file/d/{f_id}/view"
                job.current_item_label = f"Mengunduh & menilai {f_name} ({index}/{len(folder_files)})"

                dl_res = await drive_service.download_file_by_id(
                    file_id=f_id,
                    filename_prefix=f"cand_{index:03d}",
                    original_url=file_url,
                )
                meta = CandidateMetadataInput(no=index, link_cv=file_url)

                if not dl_res.success or not dl_res.local_file_path:
                    failed_ext = PDFExtractionResult(
                        success=False,
                        file_name=f_name,
                        error_message=dl_res.error_message,
                        flags=dl_res.flags,
                    )
                    res = await gemini_screener_service.screen_from_extraction(
                        extraction=failed_ext,
                        job_criteria=job.job_criteria,
                        metadata=meta,
                        initial_flags=dl_res.flags,
                        cv_link=file_url,
                        knockout_on_admin_failure=job.knockout_on_admin_failure,
                        api_key_override=api_key_override,
                        model_override=model_override,
                    )
                else:
                    extraction = pdf_parser_service.extract_from_file(
                        dl_res.local_file_path
                    )
                    extraction.file_name = f_name
                    try:
                        res = await gemini_screener_service.screen_from_extraction(
                            extraction=extraction,
                            job_criteria=job.job_criteria,
                            metadata=meta,
                            initial_flags=dl_res.flags,
                            cv_link=file_url,
                            knockout_on_admin_failure=job.knockout_on_admin_failure,
                            api_key_override=api_key_override,
                            model_override=model_override,
                        )
                    except Exception as exc:
                        res = CandidateScreeningResult(
                            candidate_id=f"cand_{uuid.uuid4().hex[:10]}",
                            no=index,
                            candidate_name=f_name.replace(".pdf", ""),
                            cv_link=file_url,
                            source_file_name=f_name,
                            admin_status=AdminStatus.NEEDS_CHECK,
                            flags=["AI_EVALUATION_ERROR"],
                            flag_string="AI_EVALUATION_ERROR",
                            verdict=Verdict.ADMIN_FLAGGED,
                            verdict_label=Verdict.ADMIN_FLAGGED.label_id,
                            summary=f"Gagal evaluasi AI: {str(exc)}",
                        )

                async with lock:
                    job.results.append(res)
                    self.recalculate_stats(job)
                    self._persist_job(job)

        await asyncio.gather(
            *(
                process_drive_file(idx, finfo)
                for idx, finfo in enumerate(folder_files, start=1)
            )
        )

        job.results.sort(key=lambda r: (r.no or 999999))
        job.state = BatchJobState.COMPLETED
        job.completed_at = datetime.now(timezone.utc).isoformat()
        job.current_item_label = "Selesai"

        try:
            export_path = excel_exporter_service.export_batch_to_excel(job)
            job.export_file_name = export_path.name
        except Exception:
            pass

        self._persist_job(job)
        return job

    async def run_mode_c_spreadsheet_batch(
        self,
        batch_id: str,
        candidates: List[CandidateMetadataInput],
        api_key_override: Optional[str] = None,
        model_override: Optional[str] = None,
    ) -> BatchJobResponse:
        """Execute Mode C (Spreadsheet / Google Sheets rows) batch screening."""
        job = self._jobs[batch_id]
        job.state = BatchJobState.PROCESSING
        job.stats.total_candidates = len(candidates)
        self._persist_job(job)

        semaphore = asyncio.Semaphore(job.concurrency)
        lock = asyncio.Lock()

        async def process_candidate_row(
            index: int, meta: CandidateMetadataInput
        ) -> None:
            async with semaphore:
                meta.no = meta.no or index
                job.current_item_label = (
                    f"Memproses {meta.nama_lengkap} ({index}/{len(candidates)})"
                )
                try:
                    if not meta.link_cv or not meta.link_cv.strip():
                        empty_ext = PDFExtractionResult(
                            success=False,
                            file_name="missing_cv.pdf",
                            error_message="Kandidat tidak melampirkan tautan CV.",
                            flags=["MISSING_CV"],
                        )
                        res = await gemini_screener_service.screen_from_extraction(
                            extraction=empty_ext,
                            job_criteria=job.job_criteria,
                            metadata=meta,
                            initial_flags=["MISSING_CV"],
                            strict_form_validation=job.strict_form_validation,
                            portfolio_url=meta.link_portofolio,
                            cv_link="",
                            knockout_on_admin_failure=job.knockout_on_admin_failure,
                            api_key_override=api_key_override,
                            model_override=model_override,
                        )
                    else:
                        res = await gemini_screener_service.screen_from_drive_url(
                            drive_url=meta.link_cv,
                            job_criteria=job.job_criteria,
                            metadata=meta,
                            portfolio_url=meta.link_portofolio,
                            strict_form_validation=job.strict_form_validation,
                            knockout_on_admin_failure=job.knockout_on_admin_failure,
                            api_key_override=api_key_override,
                            model_override=model_override,
                        )
                except Exception as exc:
                    res = CandidateScreeningResult(
                        candidate_id=f"cand_{uuid.uuid4().hex[:10]}",
                        no=meta.no,
                        candidate_name=meta.nama_lengkap or f"Kandidat #{index}",
                        email=meta.email,
                        phone=meta.nomor_whatsapp,
                        education=meta.pendidikan,
                        major_and_batch=meta.jurusan_angkatan,
                        institution=meta.asal_instansi,
                        first_division=meta.pilihan_divisi_pertama,
                        first_position=meta.pilihan_posisi_pertama,
                        cv_link=meta.link_cv,
                        portfolio_link=meta.link_portofolio,
                        admin_status=AdminStatus.NEEDS_CHECK,
                        flags=["AI_EVALUATION_ERROR"],
                        flag_string="AI_EVALUATION_ERROR",
                        verdict=Verdict.ADMIN_FLAGGED,
                        verdict_label=Verdict.ADMIN_FLAGGED.label_id,
                        summary=f"Gagal evaluasi AI: {str(exc)}",
                    )

                async with lock:
                    job.results.append(res)
                    self.recalculate_stats(job)
                    self._persist_job(job)

        await asyncio.gather(
            *(
                process_candidate_row(idx, cand)
                for idx, cand in enumerate(candidates, start=1)
            )
        )

        job.results.sort(key=lambda r: (r.no or 999999))
        job.state = BatchJobState.COMPLETED
        job.completed_at = datetime.now(timezone.utc).isoformat()
        job.current_item_label = "Selesai"

        try:
            export_path = excel_exporter_service.export_batch_to_excel(job)
            job.export_file_name = export_path.name
        except Exception:
            pass

        self._persist_job(job)
        return job

    def update_candidate_review(
        self,
        batch_id: str,
        candidate_id: str,
        review: ReviewerUpdateRequest,
    ) -> Optional[CandidateScreeningResult]:
        """Update human-in-the-loop reviewer fields for a candidate and refresh persisted state."""
        job = self._jobs.get(batch_id)
        if not job:
            return None

        for cand in job.results:
            if cand.candidate_id == candidate_id:
                cand.reviewer_notes = review.reviewer_notes
                cand.reviewer_final_status = review.reviewer_final_status
                cand.reviewer_final_reason = review.reviewer_final_reason
                self._persist_job(job)
                # Regenerate Excel export so reviewer notes are included
                try:
                    export_path = excel_exporter_service.export_batch_to_excel(job)
                    job.export_file_name = export_path.name
                    self._persist_job(job)
                except Exception:
                    pass
                return cand
        return None


batch_screening_service = BatchScreeningService()

import asyncio
import json
from typing import List, Optional
from fastapi import APIRouter, BackgroundTasks, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.core.config import EXPORT_DIR, settings
from app.models.schemas import (
    BatchDriveFolderRequest,
    BatchGoogleSheetRequest,
    BatchIngestionMode,
    BatchJobResponse,
    CandidateScreeningResult,
    JobCriteria,
    PDFExtractionResult,
    ReviewerUpdateRequest,
    SingleDriveScreenRequest,
)
from app.services.batch_service import batch_screening_service
from app.services.drive_service import drive_service
from app.services.excel_exporter import excel_exporter_service
from app.services.gemini_screener import gemini_screener_service
from app.services.pdf_parser import pdf_parser_service
from app.services.spreadsheet_service import spreadsheet_service

router = APIRouter(prefix="/api/v1", tags=["CV Screening Engine"])


@router.get("/health")
async def health_check():
    """Verify API status and Gemini configuration readiness."""
    has_key = bool(
        settings.GEMINI_API_KEY
        and settings.GEMINI_API_KEY != "your_gemini_api_key_here"
    )
    return {
        "status": "ok",
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "gemini_model": settings.GEMINI_MODEL,
        "available_gemini_models": settings.AVAILABLE_GEMINI_MODELS,
        "gemini_api_key_configured": has_key,
        "min_text_length_chars": settings.MIN_TEXT_LENGTH_CHARS,
    }


@router.post("/parse/pdf", response_model=PDFExtractionResult)
async def parse_uploaded_pdf(file: UploadFile = File(...)):
    """
    Standalone endpoint to test PDF text extraction via PyMuPDF and check
    for short/scanned text flags.
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400, detail="File harus berformat .pdf"
        )
    pdf_bytes = await file.read()
    return pdf_parser_service.extract_from_bytes(
        pdf_bytes=pdf_bytes, file_name=file.filename
    )


@router.post("/parse/drive")
async def parse_drive_url(drive_url: str = Form(...)):
    """
    Test Google Drive URL classification, download (or folder inspection),
    and PDF text extraction.
    """
    url_type, identifier = drive_service.classify_drive_url(drive_url)
    dl_res = await drive_service.download_from_url(drive_url)

    extraction = None
    if dl_res.success and dl_res.local_file_path:
        extraction = pdf_parser_service.extract_from_file(dl_res.local_file_path)

    return {
        "url_classification": url_type,
        "identifier": identifier,
        "download_result": dl_res,
        "extraction_result": extraction,
    }


@router.post("/screen/pdf", response_model=CandidateScreeningResult)
async def screen_single_pdf(
    file: UploadFile = File(...),
    job_criteria_json: str = Form(
        ..., description="JSON string of JobCriteria schema"
    ),
    portfolio_url: str = Form(default=""),
    knockout_on_admin_failure: bool = Form(default=True),
    x_gemini_api_key: Optional[str] = Header(default=None),
    x_gemini_model: Optional[str] = Header(default=None),
):
    """
    Run full 3-Tier Screening on an uploaded PDF file against JobCriteria.
    """
    try:
        job_criteria = JobCriteria.model_validate(json.loads(job_criteria_json))
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Format job_criteria_json tidak valid: {str(exc)}",
        )

    pdf_bytes = await file.read()
    extraction = pdf_parser_service.extract_from_bytes(
        pdf_bytes=pdf_bytes,
        file_name=file.filename or "uploaded_cv.pdf",
    )

    try:
        result = await gemini_screener_service.screen_from_extraction(
            extraction=extraction,
            job_criteria=job_criteria,
            portfolio_url=portfolio_url,
            knockout_on_admin_failure=knockout_on_admin_failure,
            api_key_override=x_gemini_api_key,
            model_override=x_gemini_model,
        )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/screen/drive", response_model=CandidateScreeningResult)
async def screen_single_drive_link(
    payload: SingleDriveScreenRequest,
    x_gemini_api_key: Optional[str] = Header(default=None),
    x_gemini_model: Optional[str] = Header(default=None),
):
    """
    Run full 3-Tier Screening on a Google Drive file or folder link.
    """
    try:
        result = await gemini_screener_service.screen_from_drive_url(
            drive_url=payload.drive_url,
            job_criteria=payload.job_criteria,
            metadata=payload.candidate_metadata,
            portfolio_url=payload.portfolio_url or "",
            knockout_on_admin_failure=payload.knockout_on_admin_failure,
            api_key_override=x_gemini_api_key,
            model_override=x_gemini_model,
        )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ============================================================================
# PHASE 2: BATCH SCREENING & EXCEL EXPORT ENDPOINTS
# ============================================================================


@router.post("/batch/upload", response_model=BatchJobResponse)
async def start_batch_upload(
    background_tasks: BackgroundTasks,
    files: List[UploadFile] = File(
        ..., description="Multiple .pdf files or a .zip archive containing PDFs"
    ),
    job_criteria_json: str = Form(
        ..., description="JSON string of JobCriteria schema"
    ),
    knockout_on_admin_failure: bool = Form(default=True),
    concurrency: int = Form(default=4),
    run_in_background: bool = Form(default=True),
    x_gemini_api_key: Optional[str] = Header(default=None),
    x_gemini_model: Optional[str] = Header(default=None),
):
    """
    Mode A: Batch screening from multiple uploaded PDF files or a .zip archive.
    """
    try:
        job_criteria = JobCriteria.model_validate(json.loads(job_criteria_json))
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Format job_criteria_json tidak valid: {str(exc)}",
        )

    raw_items = []
    for f in files:
        content = await f.read()
        raw_items.append((f.filename or "uploaded.pdf", content))

    pdf_items = batch_screening_service.unpack_uploaded_files(raw_items)
    if not pdf_items:
        raise HTTPException(
            status_code=400,
            detail="Tidak ditemukan file .pdf yang valid dari unggahan (pastikan unggah file .pdf atau .zip berisi .pdf).",
        )

    job = batch_screening_service.create_batch_job(
        mode=BatchIngestionMode.MULTI_FILE_OR_ZIP,
        job_criteria=job_criteria,
        total_items=len(pdf_items),
        knockout_on_admin_failure=knockout_on_admin_failure,
        concurrency=concurrency,
    )

    if run_in_background:
        background_tasks.add_task(
            batch_screening_service.run_mode_a_files_batch,
            job.batch_id,
            pdf_items,
            x_gemini_api_key,
            x_gemini_model,
        )
        return job

    return await batch_screening_service.run_mode_a_files_batch(
        job.batch_id, pdf_items, x_gemini_api_key, x_gemini_model
    )


@router.post("/batch/drive-folder", response_model=BatchJobResponse)
async def start_batch_drive_folder(
    payload: BatchDriveFolderRequest,
    background_tasks: BackgroundTasks,
    x_gemini_api_key: Optional[str] = Header(default=None),
    x_gemini_model: Optional[str] = Header(default=None),
):
    """
    Mode B: Batch screening all PDF files inside a public Google Drive Folder link.
    """
    url_type, identifier = drive_service.classify_drive_url(payload.folder_url)
    if url_type not in ("folder", "file") or not identifier:
        raise HTTPException(
            status_code=400,
            detail="URL Google Drive tidak valid. Masukkan tautan Folder Google Drive publik.",
        )

    job = batch_screening_service.create_batch_job(
        mode=BatchIngestionMode.DRIVE_FOLDER,
        job_criteria=payload.job_criteria,
        total_items=0,
        knockout_on_admin_failure=payload.knockout_on_admin_failure,
        concurrency=payload.concurrency,
    )

    if payload.run_in_background:
        background_tasks.add_task(
            batch_screening_service.run_mode_b_drive_folder_batch,
            job.batch_id,
            payload.folder_url,
            x_gemini_api_key,
            x_gemini_model,
        )
        return job

    return await batch_screening_service.run_mode_b_drive_folder_batch(
        job.batch_id, payload.folder_url, x_gemini_api_key, x_gemini_model
    )


@router.post("/batch/spreadsheet-file", response_model=BatchJobResponse)
async def start_batch_spreadsheet_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(..., description="Excel (.xlsx) or CSV (.csv) file"),
    job_criteria_json: str = Form(..., description="JSON string of JobCriteria schema"),
    knockout_on_admin_failure: bool = Form(default=True),
    strict_form_validation: bool = Form(default=True),
    admin_proof_required: bool = Form(default=False),
    concurrency: int = Form(default=4),
    run_in_background: bool = Form(default=True),
    x_gemini_api_key: Optional[str] = Header(default=None),
    x_gemini_model: Optional[str] = Header(default=None),
):
    """
    Mode C (File): Batch screening from an uploaded Excel (.xlsx) or CSV (.csv) recruitment sheet.
    """
    try:
        job_criteria = JobCriteria.model_validate(json.loads(job_criteria_json))
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Format job_criteria_json tidak valid: {str(exc)}",
        )

    file_bytes = await file.read()
    try:
        candidates, _ = spreadsheet_service.load_from_bytes(
            file_bytes=file_bytes,
            file_name=file.filename or "candidates.xlsx",
            admin_proof_required=admin_proof_required,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Gagal membaca file spreadsheet: {str(exc)}"
        )

    if not candidates:
        raise HTTPException(
            status_code=400,
            detail="Spreadsheet kosong atau tidak ditemukan baris kandidat yang valid.",
        )

    job = batch_screening_service.create_batch_job(
        mode=BatchIngestionMode.SPREADSHEET,
        job_criteria=job_criteria,
        total_items=len(candidates),
        knockout_on_admin_failure=knockout_on_admin_failure,
        strict_form_validation=strict_form_validation,
        concurrency=concurrency,
    )

    if run_in_background:
        background_tasks.add_task(
            batch_screening_service.run_mode_c_spreadsheet_batch,
            job.batch_id,
            candidates,
            x_gemini_api_key,
            x_gemini_model,
        )
        return job

    return await batch_screening_service.run_mode_c_spreadsheet_batch(
        job.batch_id, candidates, x_gemini_api_key, x_gemini_model
    )


@router.post("/batch/google-sheet", response_model=BatchJobResponse)
async def start_batch_google_sheet(
    payload: BatchGoogleSheetRequest,
    background_tasks: BackgroundTasks,
    x_gemini_api_key: Optional[str] = Header(default=None),
    x_gemini_model: Optional[str] = Header(default=None),
):
    """
    Mode C (Live URL): Batch screening directly from a public Google Sheets URL.
    """
    try:
        candidates, _ = await spreadsheet_service.load_from_google_sheets_url(
            spreadsheet_url=payload.spreadsheet_url,
            admin_proof_required=payload.admin_proof_required,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if not candidates:
        raise HTTPException(
            status_code=400,
            detail="Google Sheets kosong atau tidak ditemukan baris kandidat.",
        )

    job = batch_screening_service.create_batch_job(
        mode=BatchIngestionMode.SPREADSHEET,
        job_criteria=payload.job_criteria,
        total_items=len(candidates),
        knockout_on_admin_failure=payload.knockout_on_admin_failure,
        strict_form_validation=payload.strict_form_validation,
        concurrency=payload.concurrency,
    )

    if payload.run_in_background:
        background_tasks.add_task(
            batch_screening_service.run_mode_c_spreadsheet_batch,
            job.batch_id,
            candidates,
            x_gemini_api_key,
            x_gemini_model,
        )
        return job

    return await batch_screening_service.run_mode_c_spreadsheet_batch(
        job.batch_id, candidates, x_gemini_api_key, x_gemini_model
    )


@router.get("/batch", response_model=List[BatchJobResponse])
async def list_batches():
    """List all batch screening runs ordered from newest to oldest."""
    return batch_screening_service.list_batch_jobs()


@router.get("/batch/{batch_id}", response_model=BatchJobResponse)
async def get_batch_status(batch_id: str):
    """Retrieve live progress, summary stats, and candidate results for a batch job."""
    job = batch_screening_service.get_batch_job(batch_id)
    if not job:
        raise HTTPException(
            status_code=404, detail=f"Batch job '{batch_id}' tidak ditemukan."
        )
    return job


@router.patch(
    "/batch/{batch_id}/candidates/{candidate_id}/review",
    response_model=CandidateScreeningResult,
)
async def update_candidate_reviewer_decision(
    batch_id: str,
    candidate_id: str,
    review: ReviewerUpdateRequest,
):
    """Update human-in-the-loop reviewer notes and final status for a candidate."""
    updated = batch_screening_service.update_candidate_review(
        batch_id=batch_id, candidate_id=candidate_id, review=review
    )
    if not updated:
        raise HTTPException(
            status_code=404,
            detail="Batch ID atau Candidate ID tidak ditemukan.",
        )
    return updated


@router.get("/batch/{batch_id}/export")
async def export_batch_excel(batch_id: str):
    """
    Download the formatted multi-sheet Excel (.xlsx) report for a batch job.
    """
    job = batch_screening_service.get_batch_job(batch_id)
    if not job:
        raise HTTPException(
            status_code=404, detail=f"Batch job '{batch_id}' tidak ditemukan."
        )

    if job.export_file_name and (EXPORT_DIR / job.export_file_name).exists():
        excel_path = EXPORT_DIR / job.export_file_name
    else:
        excel_path = excel_exporter_service.export_batch_to_excel(job)
        job.export_file_name = excel_path.name

    return FileResponse(
        path=str(excel_path),
        filename=excel_path.name,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )

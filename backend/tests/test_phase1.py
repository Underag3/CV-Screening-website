import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import (
    AdminStatus,
    CandidateMetadataInput,
    ComponentScores,
    JobCriteria,
    RubricWeights,
    Verdict,
)
from app.services.admin_screener import admin_screener_service
from app.services.drive_service import drive_service
from app.services.gemini_screener import gemini_screener_service
from app.services.pdf_parser import pdf_parser_service


client = TestClient(app)


def create_sample_pdf_bytes(text_content: str) -> bytes:
    """Create a real valid PDF byte stream using PyMuPDF for testing."""
    doc = fitz.open()
    page = doc.new_page()
    rect = fitz.Rect(50, 50, 550, 800)
    page.insert_textbox(rect, text_content, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def test_health_endpoint():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "gemini_model" in data


def test_pdf_parser_valid_cv():
    cv_content = (
        "Budi Santoso\n"
        "Email: budi.santoso@example.com | Phone: +628123456789\n"
        "Pendidikan: S1 Teknik Informatika, Institut Teknologi Bandung (2019-2023)\n\n"
        "Pengalaman Kerja:\n"
        "1. Backend Engineer di PT Teknologi Nusantara (2023 - Sekarang)\n"
        "- Membangun REST API menggunakan FastAPI dan PostgreSQL yang melayani 50.000 request/hari.\n"
        "- Mengoptimalkan query database sehingga menurunkan latency sebesar 42%.\n"
        "- Mengintegrasikan pipeline CI/CD menggunakan Docker dan GitHub Actions.\n\n"
        "Skills: Python, FastAPI, PostgreSQL, Docker, Redis, Git, Linux."
    )
    pdf_bytes = create_sample_pdf_bytes(cv_content)
    result = pdf_parser_service.extract_from_bytes(
        pdf_bytes, file_name="Budi_Santoso_CV.pdf", save_audit_txt=True
    )
    assert result.success is True
    assert result.page_count == 1
    assert result.char_count >= 300
    assert result.is_text_too_short is False
    assert "TEXT_TOO_SHORT" not in result.flags
    assert "FastAPI" in result.text


def test_pdf_parser_short_text_flag():
    short_content = "CV singkat hasil scan gambar."
    pdf_bytes = create_sample_pdf_bytes(short_content)
    result = pdf_parser_service.extract_from_bytes(
        pdf_bytes, file_name="scan_cv.pdf", save_audit_txt=False
    )
    assert result.success is True
    assert result.is_text_too_short is True
    assert "TEXT_TOO_SHORT" in result.flags


def test_parse_pdf_api_endpoint():
    cv_content = "A" * 400
    pdf_bytes = create_sample_pdf_bytes(cv_content)
    response = client.post(
        "/api/v1/parse/pdf",
        files={"file": ("candidate.pdf", pdf_bytes, "application/pdf")},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["char_count"] >= 400


def test_drive_url_classification():
    # File URL
    u_type, f_id = drive_service.classify_drive_url(
        "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view?usp=sharing"
    )
    assert u_type == "file"
    assert f_id == "1AbCdEfGhIjKlMnOpQrStUvWxYz123456"

    # Folder URL
    u_type, folder_id = drive_service.classify_drive_url(
        "https://drive.google.com/drive/folders/1ZyXwVuTsRqPoNmLkJiHgFeDcBa654321?usp=drive_link"
    )
    assert u_type == "folder"
    assert folder_id == "1ZyXwVuTsRqPoNmLkJiHgFeDcBa654321"

    # HTML Anchor URL extraction
    u_type, anchor_id = drive_service.classify_drive_url(
        '<a href="https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz999999">Link CV</a>'
    )
    assert u_type == "file"
    assert anchor_id == "1AbCdEfGhIjKlMnOpQrStUvWxYz999999"

    # Invalid URL
    u_type, inv_id = drive_service.classify_drive_url("tidak ada")
    assert u_type == "invalid"
    assert inv_id is None


def test_admin_screener_rules():
    creative_job = JobCriteria(
        title="Graphic Designer",
        division="Creative",
        description="Membuat aset visual kampanye sosial media",
        requires_portfolio=True,
    )
    meta_no_portfolio = CandidateMetadataInput(
        nama_lengkap="Siti Aminah",
        nomor_whatsapp="0812345678",
        email="siti@example.com",
        pendidikan="S1",
        asal_instansi="UNPAD",
        pilihan_divisi_pertama="Graphic Design",
        link_cv="https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view",
        link_portofolio="-",
    )

    status, flags, flag_str = admin_screener_service.evaluate_admin_compliance(
        job_criteria=creative_job,
        metadata=meta_no_portfolio,
        initial_flags=["CV_LINK_IS_FOLDER"],
        strict_form_validation=True,
    )
    assert status == AdminStatus.NEEDS_CHECK
    assert "MISSING_PORTFOLIO_FOR_CREATIVE" in flags
    assert "CV_LINK_IS_FOLDER" in flags

    # Critical flag test
    status_crit, flags_crit, _ = admin_screener_service.evaluate_admin_compliance(
        job_criteria=creative_job,
        initial_flags=["ACCESS_DENIED"],
    )
    assert status_crit == AdminStatus.INCOMPLETE
    assert "ACCESS_DENIED" in flags_crit


def test_weighted_scoring_and_verdict():
    job = JobCriteria(
        title="Backend Developer",
        description="Python & FastAPI developer",
        weights=RubricWeights(
            experience_relevance=0.40,
            skills_match=0.30,
            education_and_certifications=0.15,
            soft_skills_and_presentation=0.15,
        ),
        shortlist_threshold=75.0,
        consider_threshold=60.0,
    )
    scores = ComponentScores(
        experience_relevance=85.0,
        skills_match=80.0,
        education_and_certifications=70.0,
        soft_skills_and_presentation=75.0,
    )
    # 85*0.4 + 80*0.3 + 70*0.15 + 75*0.15 = 34 + 24 + 10.5 + 11.25 = 79.75
    overall = gemini_screener_service.compute_weighted_score(scores, job)
    assert overall == 79.75
    assert gemini_screener_service.determine_verdict(overall, job) == Verdict.SHORTLIST
    assert gemini_screener_service.determine_verdict(65.0, job) == Verdict.CONSIDER
    assert gemini_screener_service.determine_verdict(52.0, job) == Verdict.REJECT

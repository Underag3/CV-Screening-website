import io
import json
import zipfile
from openpyxl import load_workbook
import pandas as pd
import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import (
    AdminStatus,
    BatchIngestionMode,
    BatchJobResponse,
    BatchJobState,
    BatchJobSummaryStats,
    CandidateScreeningResult,
    ComponentScores,
    JobCriteria,
    Verdict,
)
from app.services.batch_service import batch_screening_service
from app.services.excel_exporter import excel_exporter_service
from app.services.spreadsheet_service import spreadsheet_service


client = TestClient(app)


def make_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_textbox(fitz.Rect(50, 50, 550, 800), text, fontsize=11)
    b = doc.tobytes()
    doc.close()
    return b


def test_spreadsheet_auto_column_mapping():
    """Verify regex column detection handles realistic Google Form headers and HTML links."""
    df = pd.DataFrame(
        [
            {
                "Timestamp": "2026-10-27 10:00:00",
                "Nama Lengkap Peserta": "Andi Pratama",
                "Nomor WhatsApp Aktif": "081299998888",
                "Alamat Email": "andi@example.com",
                "Pendidikan Terakhir": "S1",
                "Jurusan dan Angkatan": "Teknik Informatika 2022",
                "Asal Universitas / Instansi": "Universitas Indonesia",
                "Username Instagram": "@andipratama",
                "Pilihan Divisi Pertama": "Backend Engineering",
                "Pilihan Posisi Pertama": "Backend Developer",
                "Pilihan Divisi Kedua": "Data Science",
                "Pilihan Posisi Kedua": "Data Analyst",
                "Silakan Upload Link CV Anda (PDF)": '<a href="https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view">CV Andi</a>',
                "Link Portofolio (Wajib untuk Creative)": "https://github.com/andipratama",
                "Bukti Follow Instagram": "https://drive.google.com/file/d/1Proof123456789012345/view",
            },
            {
                "Timestamp": "2026-10-27 10:05:00",
                "Nama Lengkap Peserta": "Rina Sari",
                "Nomor WhatsApp Aktif": "081377776666",
                "Alamat Email": "rina@example.com",
                "Pendidikan Terakhir": "S1",
                "Jurusan dan Angkatan": "DKV 2023",
                "Asal Universitas / Instansi": "ITB",
                "Username Instagram": "@rinasari",
                "Pilihan Divisi Pertama": "Graphic Design",
                "Pilihan Posisi Pertama": "Graphic Designer",
                "Pilihan Divisi Kedua": "-",
                "Pilihan Posisi Kedua": "-",
                "Silakan Upload Link CV Anda (PDF)": "https://drive.google.com/drive/folders/1FolderAbCdEfGhIjKlMnOpQrStUvWxYz",
                "Link Portofolio (Wajib untuk Creative)": "tidak ada",
                "Bukti Follow Instagram": "-",
            },
        ]
    )

    excel_buf = io.BytesIO()
    df.to_excel(excel_buf, index=False, engine="openpyxl")
    excel_bytes = excel_buf.getvalue()

    candidates, col_map = spreadsheet_service.load_from_bytes(
        file_bytes=excel_bytes,
        file_name="form_responses.xlsx",
        admin_proof_required=True,
    )

    assert len(candidates) == 2
    assert col_map["nama_lengkap"] == "Nama Lengkap Peserta"
    assert col_map["link_cv"] == "Silakan Upload Link CV Anda (PDF)"

    # Candidate 1 checks
    c1 = candidates[0]
    assert c1.nama_lengkap == "Andi Pratama"
    assert (
        c1.link_cv
        == "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view"
    )
    assert c1.admin_proof_present is True

    # Candidate 2 checks (missing proof and blank portfolio normalized)
    c2 = candidates[1]
    assert c2.nama_lengkap == "Rina Sari"
    assert c2.link_portofolio == ""
    assert c2.admin_proof_present is False


def test_zip_unpacking():
    """Verify .zip archive unpacking extracts only valid PDF files and ignores __MACOSX."""
    zip_buf = io.BytesIO()
    pdf1 = make_pdf_bytes("Candidate 1 CV Content " * 20)
    pdf2 = make_pdf_bytes("Candidate 2 CV Content " * 20)

    with zipfile.ZipFile(zip_buf, "w") as zf:
        zf.writestr("cv_kandidat_1.pdf", pdf1)
        zf.writestr("nested_folder/cv_kandidat_2.pdf", pdf2)
        zf.writestr("__MACOSX/._cv_kandidat_1.pdf", b"junk")
        zf.writestr("notes.txt", b"ignore me")

    unpacked = batch_screening_service.unpack_uploaded_files(
        [("kumpulan_cv.zip", zip_buf.getvalue())]
    )
    assert len(unpacked) == 2
    names = [item[0] for item in unpacked]
    assert "cv_kandidat_1.pdf" in names
    assert "cv_kandidat_2.pdf" in names


def test_excel_exporter_multi_sheet_and_24_columns():
    """Verify multi-sheet Excel export produces exact 24-column main sheet and AI breakdown."""
    job_criteria = JobCriteria(
        title="Fullstack Engineer",
        division="Technology",
        description="Build web apps with FastAPI and Next.js",
        core_skills=["Python", "FastAPI", "React", "Next.js"],
    )
    res1 = CandidateScreeningResult(
        candidate_id="cand_001",
        no=1,
        candidate_name="Dimas Saputra",
        email="dimas@example.com",
        phone="081111222333",
        education="S1",
        major_and_batch="Ilmu Komputer 2021",
        institution="UGM",
        first_division="Technology",
        first_position="Fullstack Engineer",
        cv_link="https://drive.google.com/file/d/123/view",
        portfolio_link="https://dimas.dev",
        admin_status=AdminStatus.COMPLETE,
        flags=[],
        flag_string="",
        overall_score=86.5,
        first_division_score=86.5,
        component_scores=ComponentScores(
            experience_relevance=88.0,
            skills_match=90.0,
            education_and_certifications=80.0,
            soft_skills_and_presentation=82.0,
        ),
        total_experience_years=2.5,
        detected_skills=["Python", "FastAPI", "Next.js", "PostgreSQL"],
        verdict=Verdict.SHORTLIST,
        verdict_label="Lolos",
        recommended_division="Technology",
        summary="Kandidat sangat kuat di Fullstack Python & Next.js.",
        strengths=["Berpengalaman membangun produksi API", "Portofolio lengkap"],
        gaps_and_concerns=["Belum banyak pengalaman cloud AWS"],
        interview_questions=["Ceritakan tantangan skalabilitas API yang pernah Anda tangani?"],
    )

    batch_job = BatchJobResponse(
        batch_id="batch_test_export_01",
        mode=BatchIngestionMode.SPREADSHEET,
        state=BatchJobState.COMPLETED,
        job_criteria=job_criteria,
        created_at="2026-10-27T12:00:00Z",
        completed_at="2026-10-27T12:01:00Z",
        progress_percent=100.0,
        stats=BatchJobSummaryStats(
            total_candidates=1,
            processed_candidates=1,
            shortlisted_count=1,
            average_score=86.5,
        ),
        results=[res1],
    )

    xlsx_path = excel_exporter_service.export_batch_to_excel(batch_job)
    assert xlsx_path.exists()

    wb = load_workbook(xlsx_path)
    assert "hasil_screening" in wb.sheetnames
    assert "ai_detailed_breakdown" in wb.sheetnames
    assert "ringkasan_eksekutif" in wb.sheetnames

    ws_main = wb["hasil_screening"]
    headers = [cell.value for cell in ws_main[1]]
    assert len(headers) == 24
    assert headers[0] == "No"
    assert headers[1] == "Nama Lengkap"
    assert headers[14] == "Status Administrasi"
    assert headers[16] == "Skor Divisi Pertama"
    assert headers[19] == "Rekomendasi Status"
    assert headers[23] == "Alasan Final Reviewer"
    assert ws_main["B2"].value == "Dimas Saputra"
    assert ws_main["T2"].value == "Lolos"
    assert ws_main["Q2"].number_format == '0.0"%"'


def test_batch_spreadsheet_endpoint_knockout_and_reviewer_flow():
    """
    End-to-end test of Mode C (/api/v1/batch/spreadsheet-file), status retrieval,
    reviewer PATCH update, and Excel export download.
    """
    df = pd.DataFrame(
        [
            {
                "Nama Lengkap": "Kandidat Tanpa CV",
                "Nomor WhatsApp": "081200001111",
                "Email": "tanpacv@example.com",
                "Pendidikan": "S1",
                "Jurusan dan Angkatan": "SI 2022",
                "Asal Instansi": "ITS",
                "Pilihan Divisi Pertama": "Graphic Design",
                "Pilihan Posisi Pertama": "Designer",
                "Link CV": "-",
                "Link Portofolio": "-",
            },
            {
                "Nama Lengkap": "Kandidat Link Invalid",
                "Nomor WhatsApp": "081200002222",
                "Email": "invalid@example.com",
                "Pendidikan": "S1",
                "Jurusan dan Angkatan": "TI 2022",
                "Asal Instansi": "UB",
                "Pilihan Divisi Pertama": "Backend",
                "Pilihan Posisi Pertama": "Developer",
                "Link CV": "bukan_sebuah_url",
                "Link Portofolio": "https://github.com/user",
            },
        ]
    )
    buf = io.BytesIO()
    df.to_excel(buf, index=False, engine="openpyxl")

    job_criteria = {
        "title": "Graphic Designer & Developer",
        "division": "Creative & Tech",
        "description": "Design and code",
        "core_skills": ["Figma", "Python"],
    }

    resp = client.post(
        "/api/v1/batch/spreadsheet-file",
        files={
            "file": (
                "pelamar.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        data={
            "job_criteria_json": json.dumps(job_criteria),
            "knockout_on_admin_failure": "true",
            "strict_form_validation": "true",
            "run_in_background": "false",
        },
    )
    assert resp.status_code == 200
    batch_data = resp.json()
    batch_id = batch_data["batch_id"]
    assert batch_data["state"] == "completed"
    assert batch_data["stats"]["total_candidates"] == 2
    assert batch_data["stats"]["admin_flagged_count"] == 2

    # Check candidate 1 flags (MISSING_CV + MISSING_PORTFOLIO_FOR_CREATIVE)
    c1 = batch_data["results"][0]
    assert "MISSING_CV" in c1["flags"]
    assert "MISSING_PORTFOLIO_FOR_CREATIVE" in c1["flags"]
    assert c1["admin_status"] == "Tidak Lengkap"

    # Test human-in-the-loop reviewer PATCH endpoint
    cand_id = c1["candidate_id"]
    patch_resp = client.patch(
        f"/api/v1/batch/{batch_id}/candidates/{cand_id}/review",
        json={
            "reviewer_notes": "Sudah dihubungi via WA untuk kirim ulang link CV",
            "reviewer_final_status": "Dipertimbangkan",
            "reviewer_final_reason": "Menunggu susulan berkas",
        },
    )
    assert patch_resp.status_code == 200
    patched_cand = patch_resp.json()
    assert (
        patched_cand["reviewer_notes"]
        == "Sudah dihubungi via WA untuk kirim ulang link CV"
    )
    assert patched_cand["reviewer_final_status"] == "Dipertimbangkan"

    # Test Excel Export Download endpoint
    export_resp = client.get(f"/api/v1/batch/{batch_id}/export")
    assert export_resp.status_code == 200
    assert (
        export_resp.headers["content-type"]
        == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert len(export_resp.content) > 1000

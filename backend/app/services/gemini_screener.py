import asyncio
import json
import uuid
from typing import Optional
from google import genai
from google.genai import types

from app.core.config import settings
from app.models.schemas import (
    AdminStatus,
    CandidateMetadataInput,
    CandidateScreeningResult,
    ComponentScores,
    GeminiStructuredResponse,
    JobCriteria,
    PDFExtractionResult,
    Verdict,
)
from app.services.admin_screener import admin_screener_service
from app.services.drive_service import drive_service
from app.services.pdf_parser import pdf_parser_service


class GeminiScreenerService:
    """
    Tier 2 (Weighted Rubric Scoring) & Tier 3 (Qualitative AI Insights) Engine
    powered by Google Gemini API with strict JSON Structured Outputs.
    """

    def __init__(self) -> None:
        self._client: Optional[genai.Client] = None
        self._configured_key: str = ""

    def get_client(self, api_key_override: Optional[str] = None) -> genai.Client:
        effective_key = (api_key_override or settings.GEMINI_API_KEY or "").strip()
        if not effective_key or effective_key == "your_gemini_api_key_here":
            raise ValueError(
                "GEMINI_API_KEY belum dikonfigurasi. Silakan isi GEMINI_API_KEY di file .env atau kirim melalui header X-Gemini-Api-Key."
            )
        if self._client is None or self._configured_key != effective_key:
            self._client = genai.Client(api_key=effective_key)
            self._configured_key = effective_key
        return self._client

    @staticmethod
    def build_evaluation_prompt(
        cv_text: str,
        job_criteria: JobCriteria,
        metadata: Optional[CandidateMetadataInput] = None,
    ) -> str:
        core_skills_str = (
            ", ".join(job_criteria.core_skills)
            if job_criteria.core_skills
            else "Sesuai deskripsi pekerjaan"
        )
        nice_skills_str = (
            ", ".join(job_criteria.nice_to_have_skills)
            if job_criteria.nice_to_have_skills
            else "Tidak ditentukan spesifik"
        )
        edu_req = job_criteria.education_requirement or "Semua jurusan relevan"

        applicant_context = ""
        if metadata:
            applicant_context = f"""
DATA FORMULIR PELAMAR (Jika tersedia):
- Nama Form: {metadata.nama_lengkap}
- Pendidikan: {metadata.pendidikan} ({metadata.jurusan_angkatan}) - {metadata.asal_instansi}
- Pilihan Divisi 1: {metadata.pilihan_divisi_pertama} ({metadata.pilihan_posisi_pertama})
- Pilihan Divisi 2: {metadata.pilihan_divisi_kedua} ({metadata.pilihan_posisi_kedua})
- Link Portofolio: {metadata.link_portofolio or 'Tidak dilampirkan'}
"""

        return f"""Anda adalah Senior Technical Recruiter & Talent Acquisition Specialist yang objektif dan teliti.
Tugas Anda adalah mengevaluasi teks CV kandidat terhadap kriteria lowongan pekerjaan berikut secara mendalam (bukan sekadar pencocokan kata kunci pasif, melainkan menilai bukti nyata di pengalaman kerja/proyek/organisasi).

=== KRITERIA LOWONGAN (JOB DESCRIPTION) ===
- Posisi / Jabatan: {job_criteria.title}
- Divisi: {job_criteria.division or '-'}
- Deskripsi & Tanggung Jawab: {job_criteria.description}
- Core Hard Skills (Wajib): {core_skills_str}
- Nice-to-Have Skills (Nilai Tambah): {nice_skills_str}
- Pengalaman Minimal: {job_criteria.min_experience_years} tahun
- Ekspektasi Pendidikan: {edu_req}
{applicant_context}
=== PANDUAN PENILAIAN 4 DIMENSI (RENTANG 0 - 100) ===
1. experience_relevance (0-100):
   Nilai relevansi pengalaman kerja, magang, atau proyek nyata terhadap posisi {job_criteria.title}. Perhatikan kompleksitas tugas dan dampak terukur (metrics/achievements).
2. skills_match (0-100):
   Nilai penguasaan Core Hard Skills dan Nice-to-Have Skills. Berikan skor tinggi HANYA jika skill tersebut terbukti digunakan dalam pengalaman/proyek, bukan sekadar ditulis di daftar skill.
3. education_and_certifications (0-100):
   Nilai kesesuaian latar belakang pendidikan, jurusan, pelatihan/bootcamp, dan sertifikasi relevan.
4. soft_skills_and_presentation (0-100):
   Nilai kepemimpinan, kolaborasi tim, pengalaman organisasi, serta kerapian dan kejelasan struktur komunikasi tertulis di dalam CV.

Berikan analisis dalam Bahasa Indonesia yang profesional, padat, dan spesifik merujuk pada isi CV kandidat.

=== TEKS CV KANDIDAT ===
{cv_text[:28000]}
"""

    @staticmethod
    def compute_weighted_score(
        scores: ComponentScores, job_criteria: JobCriteria
    ) -> float:
        w = job_criteria.weights.normalized()
        weighted = (
            scores.experience_relevance * w["experience_relevance"]
            + scores.skills_match * w["skills_match"]
            + scores.education_and_certifications * w["education_and_certifications"]
            + scores.soft_skills_and_presentation * w["soft_skills_and_presentation"]
        )
        return round(weighted, 2)

    @staticmethod
    def determine_verdict(score: float, job_criteria: JobCriteria) -> Verdict:
        if score >= job_criteria.shortlist_threshold:
            return Verdict.SHORTLIST
        if score >= job_criteria.consider_threshold:
            return Verdict.CONSIDER
        return Verdict.REJECT

    @staticmethod
    def build_candidate_models_chain(preferred_model: Optional[str] = None) -> list[str]:
        """
        Build ordered list of Gemini 3.x Flash model identifiers to try,
        including automatic -preview suffix variants if the API requires them.
        """
        primary = (preferred_model or settings.GEMINI_MODEL or "gemini-3.8-flash").strip()
        base_models = [
            primary,
            "gemini-3.8-flash",
            "gemini-3.6-flash",
            "gemini-3.1-flash-lite",
            "gemini-3-flash",
        ]
        chain: list[str] = []
        for m in base_models:
            if m not in chain:
                chain.append(m)
            preview_variant = f"{m}-preview" if not m.endswith("-preview") else m
            if preview_variant not in chain:
                chain.append(preview_variant)
        return chain

    async def evaluate_cv_text(
        self,
        cv_text: str,
        job_criteria: JobCriteria,
        metadata: Optional[CandidateMetadataInput] = None,
        api_key_override: Optional[str] = None,
        model_override: Optional[str] = None,
        max_retries: int = 3,
    ) -> GeminiStructuredResponse:
        """
        Call Gemini API with Structured JSON Schema, smart Gemini 3.x model resolution,
        and exponential backoff retry on 429 rate limits.
        """
        client = self.get_client(api_key_override=api_key_override)
        prompt = self.build_evaluation_prompt(cv_text, job_criteria, metadata)
        models_to_try = self.build_candidate_models_chain(model_override)

        last_error: Optional[Exception] = None
        for model_name in models_to_try:
            for attempt in range(max_retries):
                try:
                    response = await asyncio.to_thread(
                        client.models.generate_content,
                        model=model_name,
                        contents=prompt,
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            response_schema=GeminiStructuredResponse,
                            temperature=0.1,
                        ),
                    )
                    if response.parsed and isinstance(
                        response.parsed, GeminiStructuredResponse
                    ):
                        return response.parsed

                    raw_json = json.loads(response.text)
                    return GeminiStructuredResponse.model_validate(raw_json)

                except Exception as exc:
                    last_error = exc
                    err_str = str(exc).lower()
                    # If model ID is not found on this API tier, immediately try next Gemini 3 variant
                    if "404" in err_str or "not_found" in err_str or "not found" in err_str:
                        break
                    if (
                        "429" in err_str
                        or "resource_exhausted" in err_str
                        or "quota" in err_str
                        or "rate" in err_str
                    ) and attempt < max_retries - 1:
                        wait_seconds = (2 ** (attempt + 1)) + 1.0
                        await asyncio.sleep(wait_seconds)
                        continue
                    break

        raise RuntimeError(f"Evaluasi Gemini API gagal: {str(last_error)}")

    async def screen_from_extraction(
        self,
        extraction: PDFExtractionResult,
        job_criteria: JobCriteria,
        metadata: Optional[CandidateMetadataInput] = None,
        initial_flags: Optional[list[str]] = None,
        strict_form_validation: bool = False,
        portfolio_url: str = "",
        cv_link: str = "",
        knockout_on_admin_failure: bool = True,
        api_key_override: Optional[str] = None,
        model_override: Optional[str] = None,
    ) -> CandidateScreeningResult:
        """
        Complete 3-Tier pipeline for a candidate given an extracted PDF result.
        """
        candidate_id = f"cand_{uuid.uuid4().hex[:10]}"
        admin_status, flags, flag_str = admin_screener_service.evaluate_admin_compliance(
            job_criteria=job_criteria,
            extraction_result=extraction,
            metadata=metadata,
            initial_flags=initial_flags,
            strict_form_validation=strict_form_validation,
            portfolio_url=portfolio_url,
        )

        fallback_name = (
            (metadata.nama_lengkap if metadata and metadata.nama_lengkap else "")
            or extraction.file_name.replace(".pdf", "").replace("_", " ").strip()
            or "Kandidat Tanpa Nama"
        )

        base_result = CandidateScreeningResult(
            candidate_id=candidate_id,
            no=metadata.no if metadata else None,
            candidate_name=fallback_name,
            email=metadata.email if metadata else "",
            phone=metadata.nomor_whatsapp if metadata else "",
            education=metadata.pendidikan if metadata else "",
            major_and_batch=metadata.jurusan_angkatan if metadata else "",
            institution=metadata.asal_instansi if metadata else "",
            instagram=metadata.instagram if metadata else "",
            first_division=(
                metadata.pilihan_divisi_pertama
                if metadata and metadata.pilihan_divisi_pertama
                else (job_criteria.division or job_criteria.title)
            ),
            first_position=(
                metadata.pilihan_posisi_pertama
                if metadata and metadata.pilihan_posisi_pertama
                else job_criteria.title
            ),
            second_division=metadata.pilihan_divisi_kedua if metadata else "",
            second_position=metadata.pilihan_posisi_kedua if metadata else "",
            cv_link=cv_link or (metadata.link_cv if metadata else ""),
            portfolio_link=portfolio_url or (metadata.link_portofolio if metadata else ""),
            source_file_name=extraction.file_name,
            admin_status=admin_status,
            flags=flags,
            flag_string=flag_str,
            cv_char_count=extraction.char_count,
            cv_page_count=extraction.page_count,
            extracted_text_preview=extraction.text[:1500] if extraction.text else "",
        )

        # Check if we must skip AI evaluation (either no readable text or knockout triggered)
        if not extraction.success or not extraction.text.strip():
            base_result.verdict = Verdict.ADMIN_FLAGGED
            base_result.verdict_label = Verdict.ADMIN_FLAGGED.label_id
            base_result.summary = (
                extraction.error_message
                or "Teks CV tidak dapat diekstraksi (file kosong, terkunci, atau merupakan gambar hasil scan)."
            )
            return base_result

        if knockout_on_admin_failure and admin_status == AdminStatus.INCOMPLETE:
            base_result.verdict = Verdict.ADMIN_FLAGGED
            base_result.verdict_label = Verdict.ADMIN_FLAGGED.label_id
            base_result.summary = (
                f"Kandidat dihentikan pada tahap Knockout Administrasi ({flag_str})."
            )
            return base_result

        # Tier 2 & 3: Gemini AI Evaluation
        gemini_eval = await self.evaluate_cv_text(
            cv_text=extraction.text,
            job_criteria=job_criteria,
            metadata=metadata,
            api_key_override=api_key_override,
            model_override=model_override,
        )

        overall_score = self.compute_weighted_score(
            gemini_eval.component_scores, job_criteria
        )
        verdict = self.determine_verdict(overall_score, job_criteria)

        # Populate enriched fields from Gemini if metadata was blank
        if not (metadata and metadata.nama_lengkap) and gemini_eval.candidate_name:
            base_result.candidate_name = gemini_eval.candidate_name
        if not base_result.email and gemini_eval.extracted_email:
            base_result.email = gemini_eval.extracted_email
        if not base_result.phone and gemini_eval.extracted_phone:
            base_result.phone = gemini_eval.extracted_phone
        if not base_result.education and gemini_eval.extracted_education:
            base_result.education = gemini_eval.extracted_education
        if not base_result.institution and gemini_eval.extracted_institution:
            base_result.institution = gemini_eval.extracted_institution

        base_result.overall_score = overall_score
        base_result.first_division_score = overall_score
        base_result.component_scores = gemini_eval.component_scores
        base_result.total_experience_years = gemini_eval.total_experience_years
        base_result.detected_skills = gemini_eval.detected_skills
        base_result.verdict = verdict
        base_result.verdict_label = verdict.label_id
        base_result.recommended_division = (
            base_result.first_division
            if verdict in (Verdict.SHORTLIST, Verdict.CONSIDER)
            else "-"
        )
        base_result.summary = gemini_eval.summary
        base_result.strengths = gemini_eval.strengths
        base_result.gaps_and_concerns = gemini_eval.gaps_and_concerns
        base_result.interview_questions = gemini_eval.interview_questions

        return base_result

    async def screen_from_drive_url(
        self,
        drive_url: str,
        job_criteria: JobCriteria,
        metadata: Optional[CandidateMetadataInput] = None,
        portfolio_url: str = "",
        strict_form_validation: bool = False,
        knockout_on_admin_failure: bool = True,
        api_key_override: Optional[str] = None,
        model_override: Optional[str] = None,
    ) -> CandidateScreeningResult:
        """
        Download CV from Google Drive (file or folder) and run full 3-tier screening.
        """
        prefix = (
            metadata.nama_lengkap[:20].replace(" ", "_")
            if metadata and metadata.nama_lengkap
            else "candidate"
        )
        dl_res = await drive_service.download_from_url(
            raw_url=drive_url,
            filename_prefix=prefix,
            auto_traverse_folder=True,
        )

        if not dl_res.success or not dl_res.local_file_path:
            failed_extraction = PDFExtractionResult(
                success=False,
                file_name=dl_res.file_name or "drive_download_failed.pdf",
                error_message=dl_res.error_message,
                flags=dl_res.flags,
            )
            return await self.screen_from_extraction(
                extraction=failed_extraction,
                job_criteria=job_criteria,
                metadata=metadata,
                initial_flags=dl_res.flags,
                strict_form_validation=strict_form_validation,
                portfolio_url=portfolio_url,
                cv_link=drive_url,
                knockout_on_admin_failure=knockout_on_admin_failure,
                api_key_override=api_key_override,
                model_override=model_override,
            )

        extraction = pdf_parser_service.extract_from_file(dl_res.local_file_path)
        return await self.screen_from_extraction(
            extraction=extraction,
            job_criteria=job_criteria,
            metadata=metadata,
            initial_flags=dl_res.flags,
            strict_form_validation=strict_form_validation,
            portfolio_url=portfolio_url,
            cv_link=drive_url,
            knockout_on_admin_failure=knockout_on_admin_failure,
            api_key_override=api_key_override,
            model_override=model_override,
        )


gemini_screener_service = GeminiScreenerService()

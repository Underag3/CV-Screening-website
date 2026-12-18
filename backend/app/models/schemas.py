from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, Field, model_validator


class AdminStatus(str, Enum):
    COMPLETE = "Administrasi Lengkap"
    NEEDS_CHECK = "Perlu Dicek"
    INCOMPLETE = "Tidak Lengkap"


class Verdict(str, Enum):
    SHORTLIST = "SHORTLIST"
    CONSIDER = "CONSIDER"
    REJECT = "REJECT"
    ADMIN_FLAGGED = "ADMIN_FLAGGED"

    @property
    def label_id(self) -> str:
        mapping = {
            "SHORTLIST": "Lolos",
            "CONSIDER": "Dipertimbangkan",
            "REJECT": "Tidak Lolos",
            "ADMIN_FLAGGED": "Bermasalah Administrasi",
        }
        return mapping.get(self.value, self.value)


class RubricWeights(BaseModel):
    """Configurable weights for Tier 2 rubric scoring (sum normalized to 1.0)."""

    experience_relevance: float = Field(default=0.35, ge=0.0, le=1.0)
    skills_match: float = Field(default=0.35, ge=0.0, le=1.0)
    education_and_certifications: float = Field(default=0.15, ge=0.0, le=1.0)
    soft_skills_and_presentation: float = Field(default=0.15, ge=0.0, le=1.0)

    def normalized(self) -> Dict[str, float]:
        total = (
            self.experience_relevance
            + self.skills_match
            + self.education_and_certifications
            + self.soft_skills_and_presentation
        )
        if total <= 0:
            return {
                "experience_relevance": 0.35,
                "skills_match": 0.35,
                "education_and_certifications": 0.15,
                "soft_skills_and_presentation": 0.15,
            }
        return {
            "experience_relevance": self.experience_relevance / total,
            "skills_match": self.skills_match / total,
            "education_and_certifications": self.education_and_certifications / total,
            "soft_skills_and_presentation": self.soft_skills_and_presentation / total,
        }


class JobCriteria(BaseModel):
    """Job vacancy criteria & scoring parameters."""

    id: str = Field(default="default-job")
    title: str = Field(..., description="Job title or target role, e.g. Backend Developer")
    division: Optional[str] = Field(default=None, description="Department or division name")
    description: str = Field(..., description="Job description and core responsibilities")
    core_skills: List[str] = Field(default_factory=list, description="Must-have technical/domain skills")
    nice_to_have_skills: List[str] = Field(default_factory=list, description="Bonus skills")
    min_experience_years: float = Field(default=0.0, ge=0.0)
    education_requirement: Optional[str] = Field(default=None, description="Expected degree/major")
    requires_portfolio: bool = Field(default=False, description="Mandatory portfolio link check")
    weights: RubricWeights = Field(default_factory=RubricWeights)
    shortlist_threshold: float = Field(default=75.0, ge=0.0, le=100.0)
    consider_threshold: float = Field(default=60.0, ge=0.0, le=100.0)


class ComponentScores(BaseModel):
    """0-100 scores across the 4 evaluation dimensions."""

    experience_relevance: float = Field(..., ge=0.0, le=100.0)
    skills_match: float = Field(..., ge=0.0, le=100.0)
    education_and_certifications: float = Field(..., ge=0.0, le=100.0)
    soft_skills_and_presentation: float = Field(..., ge=0.0, le=100.0)


class GeminiStructuredResponse(BaseModel):
    """Schema strictly enforced on Gemini API JSON output."""

    candidate_name: str = Field(description="Full name of the candidate extracted from the CV")
    extracted_email: str = Field(default="", description="Candidate email address if found")
    extracted_phone: str = Field(default="", description="Candidate phone/WhatsApp number if found")
    extracted_education: str = Field(default="", description="Highest education level and major")
    extracted_institution: str = Field(default="", description="University or school name")
    total_experience_years: float = Field(default=0.0, description="Estimated total years of relevant experience")
    detected_skills: List[str] = Field(default_factory=list, description="Key skills verified in the CV")
    component_scores: ComponentScores
    summary: str = Field(description="Concise 2-3 sentence executive summary of the candidate's profile and fit")
    strengths: List[str] = Field(description="Top 2-4 specific strengths evidenced in the CV")
    gaps_and_concerns: List[str] = Field(description="Missing skills, red flags, or areas needing verification")
    interview_questions: List[str] = Field(description="3 targeted interview questions to probe gaps or verify claims")


class PDFExtractionResult(BaseModel):
    """Result from PyMuPDF parsing."""

    success: bool
    file_path: Optional[str] = None
    file_name: str = ""
    page_count: int = 0
    char_count: int = 0
    text: str = ""
    is_text_too_short: bool = False
    error_message: Optional[str] = None
    flags: List[str] = Field(default_factory=list)


class DriveDownloadResult(BaseModel):
    """Result from downloading a Google Drive file or traversing a folder."""

    success: bool
    original_url: str
    file_id: Optional[str] = None
    is_folder: bool = False
    local_file_path: Optional[str] = None
    file_name: Optional[str] = None
    flags: List[str] = Field(default_factory=list)
    error_message: Optional[str] = None


class CandidateMetadataInput(BaseModel):
    """Optional applicant form data (e.g. from Spreadsheet / Google Form)."""

    no: Optional[int] = None
    nama_lengkap: str = ""
    nomor_whatsapp: str = ""
    email: str = ""
    pendidikan: str = ""
    jurusan_angkatan: str = ""
    asal_instansi: str = ""
    instagram: str = ""
    pilihan_divisi_pertama: str = ""
    pilihan_posisi_pertama: str = ""
    pilihan_divisi_kedua: str = ""
    pilihan_posisi_kedua: str = ""
    link_cv: str = ""
    link_portofolio: str = ""
    admin_proof_present: bool = True


class CandidateScreeningResult(BaseModel):
    """Comprehensive output for a single screened candidate (Tier 1 + Tier 2 + Tier 3)."""

    candidate_id: str
    no: Optional[int] = None
    candidate_name: str
    email: str = ""
    phone: str = ""
    education: str = ""
    major_and_batch: str = ""
    institution: str = ""
    instagram: str = ""

    # Division / Position choices
    first_division: str = ""
    first_position: str = ""
    second_division: str = ""
    second_position: str = ""

    # Links & source
    cv_link: str = ""
    portfolio_link: str = ""
    source_file_name: str = ""

    # Tier 1: Administrative Check
    admin_status: AdminStatus = AdminStatus.COMPLETE
    flags: List[str] = Field(default_factory=list)
    flag_string: str = ""

    # Extraction stats
    cv_char_count: int = 0
    cv_page_count: int = 0
    extracted_text_preview: str = ""

    # Tier 2: Weighted Scoring
    overall_score: float = 0.0
    first_division_score: float = 0.0
    second_division_score: Optional[float] = None
    component_scores: Optional[ComponentScores] = None
    total_experience_years: float = 0.0
    detected_skills: List[str] = Field(default_factory=list)

    # Tier 3: Qualitative AI Insights
    verdict: Verdict = Verdict.REJECT
    verdict_label: str = "Tidak Lolos"
    recommended_division: str = ""
    summary: str = ""
    strengths: List[str] = Field(default_factory=list)
    gaps_and_concerns: List[str] = Field(default_factory=list)
    interview_questions: List[str] = Field(default_factory=list)

    # Human-in-the-loop Reviewer Fields
    reviewer_notes: str = ""
    reviewer_final_status: str = ""
    reviewer_final_reason: str = ""


class SingleDriveScreenRequest(BaseModel):
    """Request payload for screening a single candidate via Google Drive URL."""

    drive_url: str = Field(..., description="Google Drive file or folder link")
    portfolio_url: Optional[str] = Field(default="", description="Optional portfolio link")
    candidate_metadata: Optional[CandidateMetadataInput] = None
    job_criteria: JobCriteria
    knockout_on_admin_failure: bool = Field(
        default=True,
        description="Skip Gemini evaluation if critical administrative flags occur",
    )


class BatchIngestionMode(str, Enum):
    MULTI_FILE_OR_ZIP = "multi_file_or_zip"
    DRIVE_FOLDER = "drive_folder"
    SPREADSHEET = "spreadsheet"


class BatchJobState(str, Enum):
    QUEUED = "queued"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class BatchJobSummaryStats(BaseModel):
    """Aggregated summary statistics for a batch screening run."""

    total_candidates: int = 0
    processed_candidates: int = 0
    shortlisted_count: int = 0
    considered_count: int = 0
    rejected_count: int = 0
    admin_flagged_count: int = 0
    average_score: float = 0.0


class BatchJobResponse(BaseModel):
    """Full status and result payload for a Batch Screening Job."""

    batch_id: str
    mode: BatchIngestionMode
    state: BatchJobState = BatchJobState.QUEUED
    job_criteria: JobCriteria
    knockout_on_admin_failure: bool = True
    strict_form_validation: bool = False
    concurrency: int = 4
    created_at: str
    completed_at: Optional[str] = None
    progress_percent: float = 0.0
    current_item_label: str = ""
    stats: BatchJobSummaryStats = Field(default_factory=BatchJobSummaryStats)
    results: List[CandidateScreeningResult] = Field(default_factory=list)
    export_file_name: Optional[str] = None
    error_message: Optional[str] = None


class BatchDriveFolderRequest(BaseModel):
    """Request payload for Mode B: Batch screening all PDFs inside a Google Drive Folder."""

    folder_url: str = Field(..., description="Public Google Drive Folder URL")
    job_criteria: JobCriteria
    knockout_on_admin_failure: bool = True
    concurrency: int = Field(default=4, ge=1, le=10)
    run_in_background: bool = True


class BatchGoogleSheetRequest(BaseModel):
    """Request payload for Mode C: Batch screening from a Google Sheets URL."""

    spreadsheet_url: str = Field(..., description="Public Google Sheets URL")
    job_criteria: JobCriteria
    knockout_on_admin_failure: bool = True
    strict_form_validation: bool = True
    admin_proof_required: bool = False
    concurrency: int = Field(default=4, ge=1, le=10)
    run_in_background: bool = True


class ReviewerUpdateRequest(BaseModel):
    """Human-in-the-loop reviewer override fields for a candidate."""

    reviewer_notes: str = ""
    reviewer_final_status: str = ""
    reviewer_final_reason: str = ""


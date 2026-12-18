export type AdminStatus = "Administrasi Lengkap" | "Perlu Dicek" | "Tidak Lengkap";

export type Verdict = "SHORTLIST" | "CONSIDER" | "REJECT" | "ADMIN_FLAGGED";

export type BatchIngestionMode = "multi_file_or_zip" | "drive_folder" | "spreadsheet";

export type BatchJobState = "queued" | "processing" | "completed" | "failed";

export interface RubricWeights {
  experience_relevance: number;
  skills_match: number;
  education_and_certifications: number;
  soft_skills_and_presentation: number;
}

export interface JobCriteria {
  id: string;
  title: string;
  division?: string;
  description: string;
  core_skills: string[];
  nice_to_have_skills: string[];
  min_experience_years: number;
  education_requirement?: string;
  requires_portfolio: boolean;
  weights: RubricWeights;
  shortlist_threshold: number;
  consider_threshold: number;
}

export interface ComponentScores {
  experience_relevance: number;
  skills_match: number;
  education_and_certifications: number;
  soft_skills_and_presentation: number;
}

export interface CandidateScreeningResult {
  candidate_id: string;
  no?: number | null;
  candidate_name: string;
  email: string;
  phone: string;
  education: string;
  major_and_batch: string;
  institution: string;
  instagram: string;
  first_division: string;
  first_position: string;
  second_division: string;
  second_position: string;
  cv_link: string;
  portfolio_link: string;
  source_file_name: string;
  admin_status: AdminStatus;
  flags: string[];
  flag_string: string;
  cv_char_count: number;
  cv_page_count: number;
  extracted_text_preview: string;
  overall_score: number;
  first_division_score: number;
  second_division_score?: number | null;
  component_scores?: ComponentScores | null;
  total_experience_years: number;
  detected_skills: string[];
  verdict: Verdict;
  verdict_label: string;
  recommended_division: string;
  summary: string;
  strengths: string[];
  gaps_and_concerns: string[];
  interview_questions: string[];
  reviewer_notes: string;
  reviewer_final_status: string;
  reviewer_final_reason: string;
}

export interface BatchJobSummaryStats {
  total_candidates: number;
  processed_candidates: number;
  shortlisted_count: number;
  considered_count: number;
  rejected_count: number;
  admin_flagged_count: number;
  average_score: number;
}

export interface BatchJobResponse {
  batch_id: string;
  mode: BatchIngestionMode;
  state: BatchJobState;
  job_criteria: JobCriteria;
  knockout_on_admin_failure: boolean;
  strict_form_validation: boolean;
  concurrency: number;
  created_at: string;
  completed_at?: string | null;
  progress_percent: number;
  current_item_label: string;
  stats: BatchJobSummaryStats;
  results: CandidateScreeningResult[];
  export_file_name?: string | null;
  error_message?: string | null;
}

export interface HealthStatus {
  status: string;
  app_name: string;
  version: string;
  gemini_model: string;
  available_gemini_models?: string[];
  gemini_api_key_configured: boolean;
  min_text_length_chars: number;
}

export interface ReviewerUpdateRequest {
  reviewer_notes: string;
  reviewer_final_status: string;
  reviewer_final_reason: string;
}

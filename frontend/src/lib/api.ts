import {
  BatchJobResponse,
  CandidateScreeningResult,
  HealthStatus,
  JobCriteria,
  ReviewerUpdateRequest,
} from "@/types/screening";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000/api/v1";

function buildHeaders(
  apiKey?: string,
  modelName?: string,
  isJson: boolean = false
): HeadersInit {
  const headers: Record<string, string> = {};
  if (isJson) {
    headers["Content-Type"] = "application/json";
  }
  if (apiKey && apiKey.trim()) {
    headers["X-Gemini-Api-Key"] = apiKey.trim();
  }
  if (modelName && modelName.trim()) {
    headers["X-Gemini-Model"] = modelName.trim();
  }
  return headers;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let errorMsg = `HTTP Error ${res.status}`;
    try {
      const errData = await res.json();
      if (errData.detail) {
        errorMsg =
          typeof errData.detail === "string"
            ? errData.detail
            : JSON.stringify(errData.detail);
      }
    } catch {
      // fallback
    }
    throw new Error(errorMsg);
  }
  return res.json() as Promise<T>;
}

export const screeningApi = {
  async getHealth(): Promise<HealthStatus> {
    const res = await fetch(`${API_BASE_URL}/health`, { cache: "no-store" });
    return handleResponse<HealthStatus>(res);
  },

  async startBatchUpload(params: {
    files: File[];
    jobCriteria: JobCriteria;
    knockoutOnAdminFailure: boolean;
    concurrency: number;
    apiKey?: string;
    modelName?: string;
  }): Promise<BatchJobResponse> {
    const formData = new FormData();
    params.files.forEach((f) => formData.append("files", f));
    formData.append("job_criteria_json", JSON.stringify(params.jobCriteria));
    formData.append(
      "knockout_on_admin_failure",
      String(params.knockoutOnAdminFailure)
    );
    formData.append("concurrency", String(params.concurrency));
    formData.append("run_in_background", "true");

    const res = await fetch(`${API_BASE_URL}/batch/upload`, {
      method: "POST",
      headers: buildHeaders(params.apiKey, params.modelName, false),
      body: formData,
    });
    return handleResponse<BatchJobResponse>(res);
  },

  async startBatchDriveFolder(params: {
    folderUrl: string;
    jobCriteria: JobCriteria;
    knockoutOnAdminFailure: boolean;
    concurrency: number;
    apiKey?: string;
    modelName?: string;
  }): Promise<BatchJobResponse> {
    const res = await fetch(`${API_BASE_URL}/batch/drive-folder`, {
      method: "POST",
      headers: buildHeaders(params.apiKey, params.modelName, true),
      body: JSON.stringify({
        folder_url: params.folderUrl,
        job_criteria: params.jobCriteria,
        knockout_on_admin_failure: params.knockoutOnAdminFailure,
        concurrency: params.concurrency,
        run_in_background: true,
      }),
    });
    return handleResponse<BatchJobResponse>(res);
  },

  async startBatchSpreadsheetFile(params: {
    file: File;
    jobCriteria: JobCriteria;
    knockoutOnAdminFailure: boolean;
    strictFormValidation: boolean;
    adminProofRequired: boolean;
    concurrency: number;
    apiKey?: string;
    modelName?: string;
  }): Promise<BatchJobResponse> {
    const formData = new FormData();
    formData.append("file", params.file);
    formData.append("job_criteria_json", JSON.stringify(params.jobCriteria));
    formData.append(
      "knockout_on_admin_failure",
      String(params.knockoutOnAdminFailure)
    );
    formData.append(
      "strict_form_validation",
      String(params.strictFormValidation)
    );
    formData.append(
      "admin_proof_required",
      String(params.adminProofRequired)
    );
    formData.append("concurrency", String(params.concurrency));
    formData.append("run_in_background", "true");

    const res = await fetch(`${API_BASE_URL}/batch/spreadsheet-file`, {
      method: "POST",
      headers: buildHeaders(params.apiKey, params.modelName, false),
      body: formData,
    });
    return handleResponse<BatchJobResponse>(res);
  },

  async startBatchGoogleSheet(params: {
    spreadsheetUrl: string;
    jobCriteria: JobCriteria;
    knockoutOnAdminFailure: boolean;
    strictFormValidation: boolean;
    adminProofRequired: boolean;
    concurrency: number;
    apiKey?: string;
    modelName?: string;
  }): Promise<BatchJobResponse> {
    const res = await fetch(`${API_BASE_URL}/batch/google-sheet`, {
      method: "POST",
      headers: buildHeaders(params.apiKey, params.modelName, true),
      body: JSON.stringify({
        spreadsheet_url: params.spreadsheetUrl,
        job_criteria: params.jobCriteria,
        knockout_on_admin_failure: params.knockoutOnAdminFailure,
        strict_form_validation: params.strictFormValidation,
        admin_proof_required: params.adminProofRequired,
        concurrency: params.concurrency,
        run_in_background: true,
      }),
    });
    return handleResponse<BatchJobResponse>(res);
  },

  async listBatches(): Promise<BatchJobResponse[]> {
    const res = await fetch(`${API_BASE_URL}/batch`, { cache: "no-store" });
    return handleResponse<BatchJobResponse[]>(res);
  },

  async getBatchStatus(batchId: string): Promise<BatchJobResponse> {
    const res = await fetch(`${API_BASE_URL}/batch/${batchId}`, {
      cache: "no-store",
    });
    return handleResponse<BatchJobResponse>(res);
  },

  async updateCandidateReview(
    batchId: string,
    candidateId: string,
    review: ReviewerUpdateRequest
  ): Promise<CandidateScreeningResult> {
    const res = await fetch(
      `${API_BASE_URL}/batch/${batchId}/candidates/${candidateId}/review`,
      {
        method: "PATCH",
        headers: buildHeaders(undefined, undefined, true),
        body: JSON.stringify(review),
      }
    );
    return handleResponse<CandidateScreeningResult>(res);
  },

  getExportExcelUrl(batchId: string): string {
    return `${API_BASE_URL}/batch/${batchId}/export`;
  },
};

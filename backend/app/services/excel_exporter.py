from datetime import datetime
from pathlib import Path
from typing import List
import pandas as pd
from openpyxl import load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

from app.core.config import EXPORT_DIR
from app.models.schemas import (
    BatchJobResponse,
    CandidateScreeningResult,
    Verdict,
)


class ExcelExporterService:
    """
    Audit-ready Excel (.xlsx) generator with multi-sheet structure:
    1. `hasil_screening` (24-column standard recruitment template compatible with legacy workflow)
    2. `ai_detailed_breakdown` (Deep Gemini 4-dimension scores, strengths, gaps, & interview questions)
    3. `ringkasan_eksekutif` (Batch summary KPIs & Job Criteria metadata)
    """

    HEADER_FILL = PatternFill("solid", fgColor="1F4E78")
    HEADER_FONT = Font(color="FFFFFF", bold=True, size=10)
    THIN_BORDER = Border(
        bottom=Side(style="thin", color="D9D9D9"),
        top=Side(style="thin", color="D9D9D9"),
        left=Side(style="thin", color="E5E5E5"),
        right=Side(style="thin", color="E5E5E5"),
    )

    STATUS_FILLS = {
        "Lolos": PatternFill("solid", fgColor="E2EFDA"),
        "Dipertimbangkan": PatternFill("solid", fgColor="FFF2CC"),
        "Tidak Lolos": PatternFill("solid", fgColor="FCE4D6"),
        "Bermasalah Administrasi": PatternFill("solid", fgColor="EDEDED"),
    }

    @classmethod
    def build_main_sheet_dataframe(
        cls, results: List[CandidateScreeningResult]
    ) -> pd.DataFrame:
        rows = []
        for idx, res in enumerate(results, start=1):
            # Compose a rich Alasan Otomatis combining summary, strengths, and gaps
            alasan_parts = []
            if res.summary:
                alasan_parts.append(res.summary)
            if res.strengths:
                alasan_parts.append("Strengths: " + "; ".join(res.strengths[:3]))
            if res.gaps_and_concerns:
                alasan_parts.append("Gaps: " + "; ".join(res.gaps_and_concerns[:2]))
            alasan_otomatis = " | ".join(alasan_parts)

            rows.append(
                {
                    "No": res.no or idx,
                    "Nama Lengkap": res.candidate_name,
                    "Nomor WhatsApp": res.phone,
                    "Email": res.email,
                    "Pendidikan": res.education,
                    "Jurusan dan Angkatan": res.major_and_batch,
                    "Asal Instansi": res.institution,
                    "Instagram": res.instagram,
                    "Pilihan Divisi Pertama": res.first_division,
                    "Pilihan Posisi Pertama": res.first_position,
                    "Pilihan Divisi Kedua": res.second_division,
                    "Pilihan Posisi Kedua": res.second_position,
                    "Link CV": res.cv_link or res.source_file_name,
                    "Link Portofolio": res.portfolio_link,
                    "Status Administrasi": res.admin_status.value,
                    "Flag": res.flag_string,
                    "Skor Divisi Pertama": res.first_division_score,
                    "Skor Divisi Kedua": (
                        res.second_division_score
                        if res.second_division_score is not None
                        else ""
                    ),
                    "Rekomendasi Divisi": res.recommended_division,
                    "Rekomendasi Status": res.verdict_label,
                    "Alasan Otomatis": alasan_otomatis,
                    "Catatan Reviewer": res.reviewer_notes,
                    "Status Final Reviewer": res.reviewer_final_status,
                    "Alasan Final Reviewer": res.reviewer_final_reason,
                }
            )

        output_columns = [
            "No",
            "Nama Lengkap",
            "Nomor WhatsApp",
            "Email",
            "Pendidikan",
            "Jurusan dan Angkatan",
            "Asal Instansi",
            "Instagram",
            "Pilihan Divisi Pertama",
            "Pilihan Posisi Pertama",
            "Pilihan Divisi Kedua",
            "Pilihan Posisi Kedua",
            "Link CV",
            "Link Portofolio",
            "Status Administrasi",
            "Flag",
            "Skor Divisi Pertama",
            "Skor Divisi Kedua",
            "Rekomendasi Divisi",
            "Rekomendasi Status",
            "Alasan Otomatis",
            "Catatan Reviewer",
            "Status Final Reviewer",
            "Alasan Final Reviewer",
        ]
        if not rows:
            return pd.DataFrame(columns=output_columns)
        return pd.DataFrame(rows)[output_columns]

    @classmethod
    def build_ai_breakdown_dataframe(
        cls, results: List[CandidateScreeningResult]
    ) -> pd.DataFrame:
        rows = []
        for idx, res in enumerate(results, start=1):
            comp = res.component_scores
            rows.append(
                {
                    "No": res.no or idx,
                    "Nama Lengkap": res.candidate_name,
                    "Rekomendasi Status": res.verdict_label,
                    "Overall Score": res.overall_score,
                    "Experience Score": comp.experience_relevance if comp else 0.0,
                    "Hard Skills Score": comp.skills_match if comp else 0.0,
                    "Education & Cert Score": (
                        comp.education_and_certifications if comp else 0.0
                    ),
                    "Soft Skills & Presentation Score": (
                        comp.soft_skills_and_presentation if comp else 0.0
                    ),
                    "Estimasi Pengalaman (Tahun)": res.total_experience_years,
                    "Skills Terdeteksi": ", ".join(res.detected_skills),
                    "Top Strengths": "\n".join(f"• {s}" for s in res.strengths),
                    "Gaps & Red Flags": "\n".join(
                        f"• {g}" for g in res.gaps_and_concerns
                    ),
                    "Rekomendasi Pertanyaan Wawancara": "\n".join(
                        f"{i}. {q}"
                        for i, q in enumerate(res.interview_questions, start=1)
                    ),
                    "Executive Summary": res.summary,
                }
            )
        return pd.DataFrame(rows)

    @classmethod
    def build_summary_dataframe(cls, batch_job: BatchJobResponse) -> pd.DataFrame:
        jc = batch_job.job_criteria
        w = jc.weights.normalized()
        stats = batch_job.stats
        summary_rows = [
            {"Parameter": "Batch ID", "Nilai": batch_job.batch_id},
            {"Parameter": "Mode Ingestion", "Nilai": batch_job.mode.value},
            {"Parameter": "Posisi / Jabatan", "Nilai": jc.title},
            {"Parameter": "Divisi", "Nilai": jc.division or "-"},
            {
                "Parameter": "Core Skills Wajib",
                "Nilai": ", ".join(jc.core_skills) if jc.core_skills else "-",
            },
            {
                "Parameter": "Threshold Lolos (Shortlist)",
                "Nilai": f">= {jc.shortlist_threshold}%",
            },
            {
                "Parameter": "Threshold Dipertimbangkan (Consider)",
                "Nilai": f">= {jc.consider_threshold}%",
            },
            {
                "Parameter": "Bobot Pengalaman Kerja",
                "Nilai": f"{round(w['experience_relevance']*100, 1)}%",
            },
            {
                "Parameter": "Bobot Hard Skills",
                "Nilai": f"{round(w['skills_match']*100, 1)}%",
            },
            {
                "Parameter": "Bobot Pendidikan & Sertifikasi",
                "Nilai": f"{round(w['education_and_certifications']*100, 1)}%",
            },
            {
                "Parameter": "Bobot Soft Skills & Presentasi",
                "Nilai": f"{round(w['soft_skills_and_presentation']*100, 1)}%",
            },
            {"Parameter": "Total Kandidat", "Nilai": str(stats.total_candidates)},
            {
                "Parameter": "Jumlah Lolos (Shortlist)",
                "Nilai": str(stats.shortlisted_count),
            },
            {
                "Parameter": "Jumlah Dipertimbangkan (Consider)",
                "Nilai": str(stats.considered_count),
            },
            {
                "Parameter": "Jumlah Tidak Lolos (Reject)",
                "Nilai": str(stats.rejected_count),
            },
            {
                "Parameter": "Jumlah Bermasalah Administrasi",
                "Nilai": str(stats.admin_flagged_count),
            },
            {
                "Parameter": "Rata-rata Skor Keseluruhan",
                "Nilai": f"{stats.average_score:.2f}%",
            },
        ]
        return pd.DataFrame(summary_rows)

    @classmethod
    def export_batch_to_excel(cls, batch_job: BatchJobResponse) -> Path:
        """
        Generate formatted multi-sheet Excel report for a BatchJobResponse
        and return the saved Path.
        """
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        file_name = f"hasil_screening_{batch_job.batch_id}_{timestamp}.xlsx"
        output_path = EXPORT_DIR / file_name

        # Sort results by overall_score descending so top candidates appear first
        sorted_results = sorted(
            batch_job.results, key=lambda r: r.overall_score, reverse=True
        )

        df_main = cls.build_main_sheet_dataframe(sorted_results)
        df_ai = cls.build_ai_breakdown_dataframe(sorted_results)
        df_summary = cls.build_summary_dataframe(batch_job)

        with pd.ExcelWriter(output_path, engine="openpyxl") as writer:
            df_main.to_excel(writer, sheet_name="hasil_screening", index=False)
            df_ai.to_excel(writer, sheet_name="ai_detailed_breakdown", index=False)
            df_summary.to_excel(writer, sheet_name="ringkasan_eksekutif", index=False)

        wb = load_workbook(output_path)

        # 1. Style 'hasil_screening'
        ws_main = wb["hasil_screening"]
        ws_main.freeze_panes = "A2"
        ws_main.auto_filter.ref = ws_main.dimensions

        for cell in ws_main[1]:
            cell.fill = cls.HEADER_FILL
            cell.font = cls.HEADER_FONT
            cell.alignment = Alignment(
                horizontal="center", vertical="center", wrap_text=True
            )

        for row in ws_main.iter_rows(min_row=2):
            status_val = str(row[19].value or "")  # Column T: Rekomendasi Status
            status_fill = cls.STATUS_FILLS.get(status_val)
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
                cell.border = cls.THIN_BORDER
            if status_fill:
                row[19].fill = status_fill

        main_widths = {
            "A": 6,
            "B": 28,
            "C": 18,
            "D": 28,
            "E": 16,
            "F": 26,
            "G": 28,
            "H": 20,
            "I": 24,
            "J": 22,
            "K": 24,
            "L": 22,
            "M": 32,
            "N": 32,
            "O": 22,
            "P": 32,
            "Q": 18,
            "R": 18,
            "S": 24,
            "T": 22,
            "U": 55,
            "V": 35,
            "W": 22,
            "X": 35,
        }
        for col_letter, width in main_widths.items():
            ws_main.column_dimensions[col_letter].width = width

        for col_letter in ("Q", "R"):
            for r_idx in range(2, ws_main.max_row + 1):
                cell = ws_main[f"{col_letter}{r_idx}"]
                if isinstance(cell.value, (int, float)):
                    cell.number_format = '0.0"%"'

        # 2. Style 'ai_detailed_breakdown'
        ws_ai = wb["ai_detailed_breakdown"]
        ws_ai.freeze_panes = "A2"
        ws_ai.auto_filter.ref = ws_ai.dimensions
        for cell in ws_ai[1]:
            cell.fill = cls.HEADER_FILL
            cell.font = cls.HEADER_FONT
            cell.alignment = Alignment(
                horizontal="center", vertical="center", wrap_text=True
            )
        for row in ws_ai.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
                cell.border = cls.THIN_BORDER

        ai_widths = {
            "A": 6,
            "B": 28,
            "C": 22,
            "D": 15,
            "E": 16,
            "F": 16,
            "G": 18,
            "H": 18,
            "I": 18,
            "J": 35,
            "K": 45,
            "L": 45,
            "M": 50,
            "N": 50,
        }
        for col_letter, width in ai_widths.items():
            ws_ai.column_dimensions[col_letter].width = width

        # 3. Style 'ringkasan_eksekutif'
        ws_sum = wb["ringkasan_eksekutif"]
        for cell in ws_sum[1]:
            cell.fill = cls.HEADER_FILL
            cell.font = cls.HEADER_FONT
        ws_sum.column_dimensions["A"].width = 36
        ws_sum.column_dimensions["B"].width = 50
        for row in ws_sum.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="center", wrap_text=True)
                cell.border = cls.THIN_BORDER

        wb.save(output_path)
        return output_path


excel_exporter_service = ExcelExporterService()

"use client";

import React, { useState } from "react";
import {
  CandidateScreeningResult,
  ReviewerUpdateRequest,
} from "@/types/screening";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  FileText,
  Save,
  UserCheck,
} from "lucide-react";

interface CandidateDetailModalProps {
  candidate: CandidateScreeningResult | null;
  onClose: () => void;
  onSaveReview: (
    candidateId: string,
    review: ReviewerUpdateRequest
  ) => Promise<void>;
}

export default function CandidateDetailModal({
  candidate,
  onClose,
  onSaveReview,
}: CandidateDetailModalProps) {
  const [notes, setNotes] = useState(candidate?.reviewer_notes || "");
  const [finalStatus, setFinalStatus] = useState(
    candidate?.reviewer_final_status || ""
  );
  const [finalReason, setFinalReason] = useState(
    candidate?.reviewer_final_reason || ""
  );
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!candidate) return null;

  const scores = candidate.component_scores;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedSuccess(false);
    try {
      await onSaveReview(candidate.candidate_id, {
        reviewer_notes: notes,
        reviewer_final_status: finalStatus,
        reviewer_final_reason: finalReason,
      });
      setSavedSuccess(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white w-full max-w-2xl h-full overflow-y-auto shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-slate-900">
                {candidate.candidate_name}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-800">
                Skor: {candidate.overall_score.toFixed(1)}%
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {candidate.first_division} &bull; {candidate.first_position}{" "}
              {candidate.institution ? `• ${candidate.institution}` : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 flex-1">
          {/* Executive Summary */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Executive Summary (Gemini AI)
            </h3>
            <p className="text-sm text-slate-800 leading-relaxed">
              {candidate.summary || "Tidak ada ringkasan evaluasi."}
            </p>
            {candidate.flags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {candidate.flags.map((flg) => (
                  <span
                    key={flg}
                    className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-mono font-semibold"
                  >
                    Flag: {flg}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 4-Dimension Rubric Breakdown */}
          {scores && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Breakdown Skor 4 Dimensi (Tier 2 Rubric)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    label: "Relevansi Pengalaman & Proyek",
                    val: scores.experience_relevance,
                  },
                  {
                    label: "Kesesuaian Hard Skills & Tools",
                    val: scores.skills_match,
                  },
                  {
                    label: "Pendidikan & Sertifikasi",
                    val: scores.education_and_certifications,
                  },
                  {
                    label: "Soft Skills & Kerapian CV",
                    val: scores.soft_skills_and_presentation,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1.5">
                      <span>{item.label}</span>
                      <span className="text-indigo-600">{item.val}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${Math.min(100, item.val)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Detected Skills */}
          {candidate.detected_skills.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Skills Terverifikasi di CV
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {candidate.detected_skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Strengths & Gaps */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2.5">
              <h4 className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Top Strengths (Kelebihan Utama)
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {candidate.strengths.length > 0 ? (
                  candidate.strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-emerald-600 font-bold">&bull;</span>
                      <span>{s}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-slate-400">Tidak ada data</li>
                )}
              </ul>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-2.5">
              <h4 className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Potential Gaps / Red Flags
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {candidate.gaps_and_concerns.length > 0 ? (
                  candidate.gaps_and_concerns.map((g, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-amber-600 font-bold">&bull;</span>
                      <span>{g}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-slate-400">Tidak ditemukan red flag</li>
                )}
              </ul>
            </div>
          </div>

          {/* Interview Questions */}
          {candidate.interview_questions.length > 0 && (
            <div className="p-4 rounded-2xl bg-indigo-50/40 border border-indigo-200 space-y-2.5">
              <h4 className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-indigo-600" />
                Rekomendasi Pertanyaan Wawancara (Interview Prep)
              </h4>
              <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700">
                {candidate.interview_questions.map((q, i) => (
                  <li key={i} className="leading-relaxed">
                    {q}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Human-in-the-loop Reviewer Form */}
          <form
            onSubmit={handleSave}
            className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-indigo-600" />
              Keputusan Akhir & Catatan Reviewer (Human-in-the-Loop)
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Status Final Reviewer
                </label>
                <select
                  value={finalStatus}
                  onChange={(e) => setFinalStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
                >
                  <option value="">-- Sesuai Rekomendasi AI --</option>
                  <option value="Lolos">Lolos (Proceed to Interview)</option>
                  <option value="Dipertimbangkan">Dipertimbangkan (Hold)</option>
                  <option value="Tidak Lolos">Tidak Lolos (Reject)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Alasan Final Reviewer
                </label>
                <input
                  type="text"
                  value={finalReason}
                  onChange={(e) => setFinalReason(e.target.value)}
                  placeholder="Contoh: Portofolio sangat sesuai kebutuhan tim"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Catatan Reviewer (Tersimpan otomatis ke laporan Excel)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tambahkan catatan wawancara atau verifikasi berkas..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
              />
            </div>

            <div className="flex items-center justify-between">
              {savedSuccess ? (
                <span className="text-xs font-semibold text-emerald-600">
                  Catatan reviewer berhasil disimpan & disinkronkan ke Excel!
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Menyimpan..." : "Simpan Keputusan Reviewer"}
              </button>
            </div>
          </form>

          {/* Extracted CV Text Preview */}
          {candidate.extracted_text_preview && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Preview Teks CV ({candidate.cv_char_count} karakter,{" "}
                {candidate.cv_page_count} halaman)
              </h4>
              <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono whitespace-pre-wrap max-h-56 overflow-y-auto">
                {candidate.extracted_text_preview}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

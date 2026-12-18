"use client";

import React, { useEffect, useState } from "react";
import {
  CandidateScreeningResult,
  ReviewerUpdateRequest,
} from "@/types/screening";
import { formatFriendlyFlag, getInitials } from "@/components/CandidateTable";
import {
  ExternalLink,
  X,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  FileText,
  Copy,
  Check,
  Building2,
  Mail,
  Phone,
  Briefcase,
} from "lucide-react";

interface CandidateInspectorProps {
  candidate: CandidateScreeningResult | null;
  onClose: () => void;
  onSaveReview: (
    candidateId: string,
    review: ReviewerUpdateRequest
  ) => Promise<void>;
}

export default function CandidateInspector({
  candidate,
  onClose,
  onSaveReview,
}: CandidateInspectorProps) {
  const [notes, setNotes] = useState("");
  const [finalStatus, setFinalStatus] = useState("");
  const [finalReason, setFinalReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  useEffect(() => {
    if (candidate) {
      setNotes(candidate.reviewer_notes || "");
      setFinalStatus(candidate.reviewer_final_status || "");
      setFinalReason(candidate.reviewer_final_reason || "");
      setSavedNotice(false);
      setCopiedQuestions(false);
    }
  }, [candidate]);

  // Close on Escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  if (!candidate) return null;

  const scores = candidate.component_scores;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveReview(candidate.candidate_id, {
        reviewer_notes: notes,
        reviewer_final_status: finalStatus,
        reviewer_final_reason: finalReason,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyInterviewQuestions = () => {
    if (!candidate.interview_questions.length) return;
    const text = candidate.interview_questions
      .map((q, idx) => `${idx + 1}. ${q}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopiedQuestions(true);
    setTimeout(() => setCopiedQuestions(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-5xl bg-[#F8F9FE] border-l border-indigo-100 h-full flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Profile Header Bar */}
        <div className="px-6 py-4 border-b border-indigo-100/80 bg-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 font-mono text-base font-bold flex items-center justify-center shrink-0">
              {getInitials(candidate.candidate_name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-500">
                  #{candidate.no || "-"}
                </span>
                <h2 className="text-base font-bold text-slate-900 truncate">
                  {candidate.candidate_name}
                </h2>
                <span className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
                  {candidate.verdict_label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-500">
                {candidate.institution && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                    {candidate.institution}
                  </span>
                )}
                {candidate.first_position && (
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="w-3.5 h-3.5 text-indigo-400" />
                    {candidate.first_division
                      ? `${candidate.first_division} — ${candidate.first_position}`
                      : candidate.first_position}
                  </span>
                )}
                {candidate.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-indigo-400" />
                    {candidate.email}
                  </span>
                )}
                {candidate.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-indigo-400" />
                    {candidate.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* External Document Links */}
            {candidate.cv_link && candidate.cv_link.startsWith("http") && (
              <a
                href={candidate.cv_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-100 bg-indigo-50/50 hover:bg-indigo-100/70 text-xs font-semibold text-indigo-600 transition"
              >
                Buka PDF Asli <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {candidate.portfolio_link &&
              candidate.portfolio_link.startsWith("http") && (
                <a
                  href={candidate.portfolio_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-100 bg-indigo-50/50 hover:bg-indigo-100/70 text-xs font-semibold text-indigo-600 transition"
                >
                  Portofolio <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

            {/* Overall Score Pill */}
            <div className="px-3.5 py-1.5 rounded-lg bg-indigo-50/70 border border-indigo-100 text-right">
              <div className="text-xs uppercase tracking-wider font-semibold text-indigo-500">
                Nilai Total
              </div>
              <div className="text-2xl font-bold font-mono text-indigo-700 tabular-nums leading-tight">
                {candidate.overall_score.toFixed(1)}
                <span className="text-xs font-normal text-indigo-400">/100</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition"
              title="Tutup (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2-Column Split Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT 7 COLUMNS: AI SCORECARD & QUALITATIVE EVALUATION */}
            <div className="lg:col-span-7 space-y-5">
              {/* Administrative Flags Alert */}
              {candidate.flags.length > 0 && (
                <div className="p-4 rounded-xl border border-rose-200/70 bg-rose-50/60 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-700">
                    <AlertCircle className="w-4 h-4" />
                    <span>Catatan Pemeriksaan Berkas ({candidate.admin_status})</span>
                  </div>
                  <ul className="space-y-1 text-xs text-rose-700">
                    {candidate.flags.map((flg) => (
                      <li key={flg} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span>{formatFriendlyFlag(flg)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Executive Summary Card */}
              <div className="p-5 rounded-xl bg-white border border-indigo-100/80 space-y-3 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-500">
                    Ringkasan Penilaian Kandidat
                  </h3>
                  <span className="text-xs font-medium text-slate-400">
                    {candidate.total_experience_years > 0
                      ? `${candidate.total_experience_years} tahun pengalaman`
                      : "Fresh Graduate"}
                  </span>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {candidate.summary ||
                    "Tidak ada ringkasan otomatis untuk kandidat ini."}
                </p>

                {candidate.detected_skills.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <div className="text-xs font-medium text-slate-400 mb-2">
                      Keahlian yang Ditemukan di CV:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {candidate.detected_skills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-0.5 rounded-md bg-indigo-50/70 border border-indigo-100 text-xs font-medium text-indigo-600"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 4-Dimension Scorecard */}
              {scores && (
                <div className="p-5 rounded-xl bg-white border border-indigo-100/80 space-y-4 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-500">
                    Rincian Nilai 4 Aspek Utama
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {[
                      {
                        label: "Pengalaman & Proyek",
                        desc: "Kesesuaian riwayat kerja/organisasi",
                        val: scores.experience_relevance,
                      },
                      {
                        label: "Keahlian & Tools",
                        desc: "Kecocokan kompetensi utama",
                        val: scores.skills_match,
                      },
                      {
                        label: "Pendidikan & Sertifikasi",
                        desc: "Latar akademik & pelatihan",
                        val: scores.education_and_certifications,
                      },
                      {
                        label: "Komunikasi & Kerapian CV",
                        desc: "Struktur penyampaian informasi",
                        val: scores.soft_skills_and_presentation,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-100 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-slate-800">
                              {item.label}
                            </div>
                            <div className="text-xs text-slate-400">
                              {item.desc}
                            </div>
                          </div>
                          <span className="font-mono text-sm font-bold text-indigo-600 tabular-nums">
                            {item.val.toFixed(0)}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-indigo-100/70 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-full"
                            style={{ width: `${Math.min(100, item.val)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pros & Considerations Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl bg-white border border-indigo-100/80 space-y-3 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-500" />
                    Kelebihan Kandidat
                  </h3>
                  {candidate.strengths.length > 0 ? (
                    <ul className="space-y-2 text-xs text-slate-700">
                      {candidate.strengths.map((s, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 leading-relaxed"
                        >
                          <span className="font-mono font-bold text-indigo-400 shrink-0">
                            +
                          </span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Tidak ada poin kelebihan spesifik.
                    </p>
                  )}
                </div>

                <div className="p-5 rounded-xl bg-white border border-indigo-100/80 space-y-3 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                    <HelpCircle className="w-4 h-4 text-indigo-400" />
                    Hal Perlu Diperhatikan
                  </h3>
                  {candidate.gaps_and_concerns.length > 0 ? (
                    <ul className="space-y-2 text-xs text-slate-700">
                      {candidate.gaps_and_concerns.map((g, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 leading-relaxed"
                        >
                          <span className="font-mono font-bold text-slate-400 shrink-0">
                            &ndash;
                          </span>
                          <span>{g}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Tidak ditemukan kekurangan mencolok.
                    </p>
                  )}
                </div>
              </div>

              {/* Structured Interview Guide */}
              {candidate.interview_questions.length > 0 && (
                <div className="p-5 rounded-xl bg-white border border-indigo-100/80 space-y-3.5 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-500">
                      Saran Pertanyaan Saat Wawancara
                    </h3>
                    <button
                      type="button"
                      onClick={handleCopyInterviewQuestions}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-100 bg-indigo-50/50 hover:bg-indigo-100/70 text-xs font-medium text-indigo-600 transition"
                    >
                      {copiedQuestions ? (
                        <>
                          <Check className="w-3 h-3" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Salin Pertanyaan
                        </>
                      )}
                    </button>
                  </div>
                  <ol className="space-y-2 text-xs text-slate-700">
                    {candidate.interview_questions.map((q, i) => (
                      <li
                        key={i}
                        className="p-3 rounded-lg bg-slate-50/70 border border-slate-100 flex items-start gap-2.5 leading-relaxed"
                      >
                        <span className="font-mono font-bold text-indigo-500 shrink-0">
                          0{i + 1}
                        </span>
                        <span>{q}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            {/* RIGHT 5 COLUMNS: HR DECISION SCORECARD + EXTRACTED CV PREVIEW */}
            <div className="lg:col-span-5 space-y-5">
              {/* HR Reviewer Decision Box */}
              <form
                onSubmit={handleSave}
                className="p-5 rounded-xl bg-white border border-indigo-200/80 space-y-4 shadow-[0_4px_20px_rgb(99,102,241,0.05)]"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                      Keputusan Akhir Anda (Opsional)
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Otomatis tersimpan ke laporan unduhan Excel (.xlsx)
                    </p>
                  </div>
                  {savedNotice && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-600 text-xs font-semibold">
                      ✓ Tersimpan
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Pilih Status Keputusan:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {["Lolos", "Dipertimbangkan", "Tidak Lolos"].map(
                      (statusOption) => {
                        const active = finalStatus === statusOption;
                        return (
                          <button
                            key={statusOption}
                            type="button"
                            onClick={() =>
                              setFinalStatus(active ? "" : statusOption)
                            }
                            className={`py-2 px-2.5 rounded-lg text-xs font-semibold border transition-all ${
                              active
                                ? "bg-indigo-500 text-white border-indigo-500 shadow-sm shadow-indigo-500/20"
                                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            {statusOption}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Alasan Singkat Keputusan
                  </label>
                  <input
                    type="text"
                    value={finalReason}
                    onChange={(e) => setFinalReason(e.target.value)}
                    placeholder="Contoh: Pengalaman relevan, lanjut tahap wawancara..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Catatan Tambahan
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Tambahkan catatan hasil review portofolio atau wawancara..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold transition shadow-sm shadow-indigo-500/20"
                >
                  {saving ? "Menyimpan..." : "Simpan Keputusan"}
                </button>
              </form>

              {/* Side-by-Side Document / CV Text Artifact Viewer */}
              <div className="p-5 rounded-xl bg-white border border-indigo-100/80 space-y-3 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-indigo-400" />
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Isi Teks Dokumen CV
                      </h3>
                      <p className="text-xs text-slate-400">
                        {candidate.source_file_name || "Dokumen PDF"} &bull;{" "}
                        {candidate.cv_page_count || 0} halaman (
                        {candidate.cv_char_count} karakter)
                      </p>
                    </div>
                  </div>
                </div>

                <pre className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-100 text-slate-700 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-[420px] overflow-y-auto">
                  {candidate.extracted_text_preview ||
                    "Teks dokumen CV tidak tersedia atau berkas gagal diekstrak."}
                </pre>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

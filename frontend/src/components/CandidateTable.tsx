"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BatchJobResponse,
  CandidateScreeningResult,
  Verdict,
} from "@/types/screening";
import {
  Search,
  LayoutList,
  Kanban,
  AlertCircle,
  CheckCircle2,
  Clock,
  XCircle,
  ArrowUpDown,
  ChevronRight,
  FileText,
  ExternalLink,
  Sparkles,
  Users,
} from "lucide-react";

interface CandidateTableProps {
  batchJob: BatchJobResponse;
  selectedCandidateId?: string | null;
  onSelectCandidate: (candidate: CandidateScreeningResult) => void;
}

const FRIENDLY_FLAG_LABELS: Record<string, string> = {
  CV_MISSING: "Berkas CV belum dilampirkan",
  CV_LINK_IS_FOLDER: "Tautan berupa folder (bukan file CV langsung)",
  ACCESS_DENIED: "Akses Google Drive terkunci (belum publik)",
  DOWNLOAD_FAILED: "Berkas CV gagal diunduh",
  NOT_PDF: "Format dokumen bukan PDF",
  CORRUPT_PDF: "Dokumen PDF rusak / tidak dapat dibuka",
  EMPTY_PDF: "Halaman PDF kosong",
  TEXT_TOO_SHORT: "Teks CV terlalu singkat / berupa gambar scan",
  PORTFOLIO_MISSING: "Tautan portofolio belum dilampirkan",
  PORTFOLIO_ACCESS_DENIED: "Tautan portofolio terkunci",
  ADMIN_PROOF_MISSING: "Bukti persyaratan administrasi belum lengkap",
  FORM_INCOMPLETE: "Data wajib formulir belum lengkap",
};

export function formatFriendlyFlag(flag: string): string {
  return FRIENDLY_FLAG_LABELS[flag] || flag.replace(/_/g, " ").toLowerCase();
}

export function getInitials(name: string): string {
  if (!name) return "CV";
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function CandidateTable({
  batchJob,
  selectedCandidateId,
  onSelectCandidate,
}: CandidateTableProps) {
  const { results, stats, state, progress_percent, current_item_label } =
    batchJob;

  const [searchQuery, setSearchQuery] = useState("");
  const [verdictFilter, setVerdictFilter] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"score_desc" | "score_asc" | "no_asc">(
    "score_desc"
  );
  const [displayMode, setDisplayMode] = useState<"table" | "kanban">("table");

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = results.filter((cand) => {
      if (verdictFilter !== "ALL" && cand.verdict !== verdictFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        cand.candidate_name,
        cand.email,
        cand.institution,
        cand.first_division,
        cand.first_position,
        cand.summary,
        cand.detected_skills.join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "score_desc") return b.overall_score - a.overall_score;
      if (sortBy === "score_asc") return a.overall_score - b.overall_score;
      return (a.no || 0) - (b.no || 0);
    });
  }, [results, searchQuery, verdictFilter, sortBy]);

  // Keyboard navigation (ArrowUp / ArrowDown)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (filteredAndSorted.length === 0) return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const currentIndex = filteredAndSorted.findIndex(
          (c) => c.candidate_id === selectedCandidateId
        );
        if (currentIndex === -1) {
          onSelectCandidate(filteredAndSorted[0]);
          return;
        }
        const nextIndex =
          e.key === "ArrowDown"
            ? Math.min(filteredAndSorted.length - 1, currentIndex + 1)
            : Math.max(0, currentIndex - 1);
        onSelectCandidate(filteredAndSorted[nextIndex]);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [filteredAndSorted, selectedCandidateId, onSelectCandidate]);

  const renderVerdictBadge = (verdict: Verdict, label: string) => {
    if (verdict === "SHORTLIST") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
          <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
          Direkomendasikan
        </span>
      );
    }
    if (verdict === "CONSIDER") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          Dipertimbangkan
        </span>
      );
    }
    if (verdict === "ADMIN_FLAGGED") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
          Kendala Berkas
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200">
        <XCircle className="w-3.5 h-3.5 text-slate-400" />
        {label || "Belum Sesuai"}
      </span>
    );
  };

  const isRunning = state === "queued" || state === "processing";
  const passRate =
    stats.total_candidates > 0
      ? Math.round((stats.shortlisted_count / stats.total_candidates) * 100)
      : 0;

  const kanbanColumns: {
    key: Verdict;
    title: string;
    subtitle: string;
    items: CandidateScreeningResult[];
  }[] = [
    {
      key: "SHORTLIST",
      title: "Direkomendasikan",
      subtitle: "Paling sesuai kriteria",
      items: filteredAndSorted.filter((c) => c.verdict === "SHORTLIST"),
    },
    {
      key: "CONSIDER",
      title: "Dipertimbangkan",
      subtitle: "Cukup potensial",
      items: filteredAndSorted.filter((c) => c.verdict === "CONSIDER"),
    },
    {
      key: "REJECT",
      title: "Belum Sesuai",
      subtitle: "Di bawah standar kualifikasi",
      items: filteredAndSorted.filter((c) => c.verdict === "REJECT"),
    },
    {
      key: "ADMIN_FLAGGED",
      title: "Kendala Berkas",
      subtitle: "Perlu cek dokumen/link",
      items: filteredAndSorted.filter((c) => c.verdict === "ADMIN_FLAGGED"),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Live Processing Banner */}
      {isRunning && (
        <div className="p-4 rounded-xl bg-white border border-indigo-200 shadow-[0_4px_20px_rgb(99,102,241,0.06)] space-y-2.5">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-semibold text-indigo-700">
              <Sparkles className="w-4 h-4 text-indigo-500 animate-pulse" />
              <span>Sedang membaca & menilai berkas CV kandidat...</span>
            </div>
            <span className="font-mono text-xs font-semibold text-indigo-600 tabular-nums">
              {stats.processed_candidates} / {stats.total_candidates} selesai (
              {progress_percent}%)
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-indigo-50 overflow-hidden">
            <div
              className="h-full bg-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, progress_percent)}%` }}
            />
          </div>
          {current_item_label && (
            <p className="text-xs text-slate-500">{current_item_label}</p>
          )}
        </div>
      )}

      {/* Soft KPI Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            key: "ALL",
            label: "Semua Pelamar",
            value: stats.total_candidates,
            sub: `${stats.processed_candidates} telah dinilai`,
          },
          {
            key: "SHORTLIST",
            label: "Direkomendasikan",
            value: stats.shortlisted_count,
            sub: `${passRate}% rasio lolos`,
          },
          {
            key: "CONSIDER",
            label: "Dipertimbangkan",
            value: stats.considered_count,
            sub: "Kandidat potensial",
          },
          {
            key: "REJECT",
            label: "Belum Sesuai",
            value: stats.rejected_count,
            sub: "Kurang memenuhi syarat",
          },
          {
            key: "ADMIN_FLAGGED",
            label: "Kendala Berkas",
            value: stats.admin_flagged_count,
            sub: "File/link terkunci",
          },
          {
            key: "AVG",
            label: "Rata-rata Nilai",
            value: `${stats.average_score.toFixed(1)}`,
            sub: "Dari skala 100",
            nonFilter: true,
          },
        ].map((metric) => {
          const isSelected =
            !metric.nonFilter && verdictFilter === metric.key;
          return (
            <button
              key={metric.key}
              type="button"
              disabled={metric.nonFilter}
              onClick={() => {
                if (!metric.nonFilter) setVerdictFilter(metric.key);
              }}
              className={`text-left p-3.5 rounded-xl border transition-all ${
                metric.nonFilter
                  ? "bg-indigo-50/40 border-indigo-100/90 cursor-default"
                  : isSelected
                  ? "bg-indigo-500 text-white border-indigo-500 shadow-md shadow-indigo-500/15"
                  : "bg-white text-slate-900 border-indigo-100/80 hover:border-indigo-200 hover:shadow-xs"
              }`}
            >
              <div
                className={`text-xs font-semibold ${
                  isSelected ? "text-indigo-100" : "text-slate-500"
                }`}
              >
                {metric.label}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums tracking-tight mt-1.5">
                {metric.value}
              </div>
              <div
                className={`text-xs mt-0.5 truncate ${
                  isSelected ? "text-indigo-100/90" : "text-slate-400"
                }`}
              >
                {metric.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Control Toolbar: Search + Sort + View Toggle (Table vs Kanban) */}
      <div className="p-3 rounded-xl bg-white border border-indigo-100/80 flex flex-wrap items-center justify-between gap-3 shadow-[0_2px_12px_rgb(99,102,241,0.03)]">
        {/* Left: Search & Stage Filter Pills */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-md min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pelamar, asal kampus, atau keahlian..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-400 transition"
            />
          </div>

          <div className="hidden xl:flex items-center gap-1 bg-slate-100/80 p-1 rounded-lg border border-slate-200/60">
            {[
              { key: "ALL", label: "Semua" },
              { key: "SHORTLIST", label: "Direkomendasikan" },
              { key: "CONSIDER", label: "Dipertimbangkan" },
              { key: "REJECT", label: "Belum Sesuai" },
              { key: "ADMIN_FLAGGED", label: "Kendala Berkas" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setVerdictFilter(tab.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  verdictFilter === tab.key
                    ? "bg-white text-indigo-600 shadow-2xs font-semibold"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Sort & Segmented View Switcher (Table / Kanban) */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "score_desc" | "score_asc" | "no_asc"
                )
              }
              className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
            >
              <option value="score_desc">Nilai Tertinggi</option>
              <option value="score_asc">Nilai Terendah</option>
              <option value="no_asc">Urutan Masuk</option>
            </select>
          </div>

          {/* Segmented View Toggle */}
          <div className="flex items-center p-1 rounded-lg bg-slate-100/80 border border-slate-200/60">
            <button
              type="button"
              onClick={() => setDisplayMode("table")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                displayMode === "table"
                  ? "bg-white text-indigo-600 shadow-2xs font-semibold"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Tabel</span>
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode("kanban")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                displayMode === "kanban"
                  ? "bg-white text-indigo-600 shadow-2xs font-semibold"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Papan Kartu</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW 1: TABLE VIEW */}
      {displayMode === "table" ? (
        <div className="bg-white rounded-xl border border-indigo-100/90 overflow-hidden shadow-[0_4px_20px_rgba(99,102,241,0.04)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4 w-12 font-mono">#</th>
                  <th className="py-3.5 px-4">Kandidat & Instansi</th>
                  <th className="py-3.5 px-4">Ringkasan Penilaian & Keahlian</th>
                  <th className="py-3.5 px-4 w-44">Nilai Kecocokan</th>
                  <th className="py-3.5 px-4 w-44">Status Rekomendasi</th>
                  <th className="py-3.5 px-4 w-28 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAndSorted.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center">
                      <FileText className="w-9 h-9 text-indigo-300 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-800">
                        Belum ada pelamar yang cocok dengan pencarian ini
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Coba ubah kata kunci pencarian atau klik kartu Semua Pelamar di atas.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredAndSorted.map((cand, idx) => {
                    const isSelected =
                      cand.candidate_id === selectedCandidateId;
                    return (
                      <tr
                        key={cand.candidate_id}
                        onClick={() => onSelectCandidate(cand)}
                        className={`group cursor-pointer transition ${
                          isSelected
                            ? "bg-indigo-50/60"
                            : "hover:bg-slate-50/70"
                        }`}
                      >
                        {/* No */}
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-400 tabular-nums align-top">
                          {cand.no || idx + 1}
                        </td>

                        {/* Candidate Profile Cell */}
                        <td className="py-3.5 px-4 align-top w-72">
                          <div className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {getInitials(cand.candidate_name)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 truncate group-hover:text-indigo-600 transition">
                                {cand.candidate_name}
                              </div>
                              <div className="text-xs text-slate-400 truncate mt-0.5">
                                {cand.institution ||
                                  cand.education ||
                                  cand.first_position ||
                                  "Pelamar"}
                              </div>
                              {cand.email && (
                                <div className="text-xs text-slate-400 truncate mt-0.5">
                                  {cand.email}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Summary & Skills Cell */}
                        <td className="py-3.5 px-4 align-top max-w-md">
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {cand.summary ||
                              "Klik untuk membaca rincian evaluasi CV pelamar ini."}
                          </p>

                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {cand.detected_skills.slice(0, 4).map((skill) => (
                              <span
                                key={skill}
                                className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700"
                              >
                                {skill}
                              </span>
                            ))}
                            {cand.detected_skills.length > 4 && (
                              <span className="text-xs text-slate-400 font-mono">
                                +{cand.detected_skills.length - 4}
                              </span>
                            )}
                          </div>

                          {cand.flags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {cand.flags.map((flg) => (
                                <span
                                  key={flg}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700"
                                >
                                  <AlertCircle className="w-3 h-3 text-rose-500" />
                                  {formatFriendlyFlag(flg)}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* Visual Score Meter Cell */}
                        <td className="py-3.5 px-4 align-top">
                          <div className="space-y-1.5">
                            <div className="flex items-baseline justify-between">
                              <span className="text-base font-bold font-mono text-slate-900 tabular-nums">
                                {cand.overall_score.toFixed(1)}
                              </span>
                              <span className="text-xs font-mono text-slate-400">
                                / 100
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.min(100, Math.max(4, cand.overall_score))}%`,
                                }}
                              />
                            </div>
                            <div className="text-xs text-slate-500 font-medium">
                              {cand.total_experience_years > 0
                                ? `${cand.total_experience_years} thn pengalaman`
                                : "Fresh Graduate / <1 thn"}
                            </div>
                          </div>
                        </td>

                        {/* Verdict Pill Cell */}
                        <td className="py-3.5 px-4 align-top">
                          <div className="space-y-1.5">
                            {renderVerdictBadge(
                              cand.verdict,
                              cand.verdict_label
                            )}
                            {cand.reviewer_final_status && (
                              <div className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md inline-block">
                                Keputusan: {cand.reviewer_final_status}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Action Cell */}
                        <td className="py-3.5 px-4 align-top text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 group-hover:text-indigo-700">
                            Review
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* VIEW 2: KANBAN BOARD VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {kanbanColumns.map((col) => (
            <div
              key={col.key}
              className="bg-slate-50/70 rounded-2xl border border-slate-200/80 p-3.5 flex flex-col max-h-[720px]"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-1 pb-3 border-b border-slate-200/70">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {col.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{col.subtitle}</p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 font-mono text-xs font-semibold text-slate-700 shadow-2xs">
                  {col.items.length}
                </span>
              </div>

              {/* Column Cards */}
              <div className="space-y-2.5 pt-3 overflow-y-auto flex-1 pr-0.5">
                {col.items.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-white/60">
                    Belum ada pelamar di tahap ini
                  </div>
                ) : (
                  col.items.map((cand) => {
                    const isSelected =
                      cand.candidate_id === selectedCandidateId;
                    return (
                      <div
                        key={cand.candidate_id}
                        onClick={() => onSelectCandidate(cand)}
                        className={`p-3.5 rounded-xl bg-white border transition-all cursor-pointer space-y-2.5 shadow-2xs ${
                          isSelected
                            ? "border-indigo-500 ring-2 ring-indigo-500/10"
                            : "border-slate-200/80 hover:border-indigo-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-md bg-indigo-50 text-indigo-600 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                              {getInitials(cand.candidate_name)}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-semibold text-slate-800 truncate">
                                {cand.candidate_name}
                              </h4>
                              <p className="text-xs text-slate-400 truncate">
                                {cand.institution || cand.first_position || "-"}
                              </p>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono text-xs font-bold border border-indigo-100">
                            {cand.overall_score.toFixed(0)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {cand.summary || "Klik untuk melihat evaluasi lengkap."}
                        </p>

                        {cand.detected_skills.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {cand.detected_skills.slice(0, 3).map((s) => (
                              <span
                                key={s}
                                className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-xs text-slate-600"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        )}

                        {cand.flags.length > 0 && (
                          <div className="text-xs text-rose-600 bg-rose-50 px-2 py-1 rounded-md border border-rose-100 truncate">
                            ⚠️ {formatFriendlyFlag(cand.flags[0])}
                          </div>
                        )}

                        {cand.cv_link && cand.cv_link.startsWith("http") && (
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-indigo-600">
                            <span>Buka Dokumen CV</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

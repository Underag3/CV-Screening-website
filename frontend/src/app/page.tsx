"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BatchJobResponse,
  CandidateScreeningResult,
  HealthStatus,
  JobCriteria,
  ReviewerUpdateRequest,
} from "@/types/screening";
import { screeningApi } from "@/lib/api";
import CandidateTable from "@/components/CandidateTable";
import CandidateInspector from "@/components/CandidateInspector";
import NewBatchModal, { ROLE_PRESETS } from "@/components/NewBatchModal";
import {
  Plus,
  Download,
  Settings,
  X,
  FolderKanban,
  FilePlus2,
  Sparkles,
  CheckCircle2,
  History,
  Home,
  ArrowRight,
  FileText,
  Folder,
  FileSpreadsheet,
  BarChart3,
  ShieldCheck,
  Briefcase,
  Users,
  UserCheck,
} from "lucide-react";

const INITIAL_JOB_CRITERIA: JobCriteria = {
  id: "job-admin",
  title: "Staf Administrasi & Operasional",
  division: "Operasional & Umum",
  description:
    "Mengelola dokumen harian, rekapitulasi data di Excel/Spreadsheet, surat-menyurat, dan koordinasi jadwal tim dengan rapi dan teliti.",
  core_skills: [
    "Microsoft Excel",
    "Google Sheets",
    "Administrasi",
    "Komunikasi",
    "Ketelitian",
  ],
  nice_to_have_skills: ["Google Docs", "Pengarsipan", "Customer Service"],
  min_experience_years: 0,
  education_requirement: "SMA/SMK, D3, atau S1 Semua Jurusan",
  requires_portfolio: false,
  weights: {
    experience_relevance: 0.35,
    skills_match: 0.35,
    education_and_certifications: 0.15,
    soft_skills_and_presentation: 0.15,
  },
  shortlist_threshold: 75,
  consider_threshold: 60,
};

const GEMINI_MODEL_OPTIONS = [
  { value: "gemini-3.8-flash", label: "Gemini 3.8 Flash (Disarankan)" },
  { value: "gemini-3.6-flash", label: "Gemini 3.6 Flash" },
  { value: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite" },
  { value: "gemini-3-flash", label: "Gemini 3 Flash" },
];

export default function HomePage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [selectedModel, setSelectedModel] = useState("gemini-3.8-flash");
  const [apiKeyOverride, setApiKeyOverride] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [jobCriteria, setJobCriteria] =
    useState<JobCriteria>(INITIAL_JOB_CRITERIA);
  const [batchHistory, setBatchHistory] = useState<BatchJobResponse[]>([]);
  const [activeBatch, setActiveBatch] = useState<BatchJobResponse | null>(null);
  const [selectedCandidate, setSelectedCandidate] =
    useState<CandidateScreeningResult | null>(null);

  const [activeNav, setActiveNav] = useState<"home" | "studio" | "pipeline">(
    "home"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchInitialData = useCallback(async () => {
    try {
      const [h, batches] = await Promise.all([
        screeningApi.getHealth(),
        screeningApi.listBatches(),
      ]);
      setHealth(h);
      if (h.gemini_model) {
        setSelectedModel(h.gemini_model);
      }
      setBatchHistory(batches);
      if (batches.length > 0 && !activeBatch) {
        setActiveBatch(batches[0]);
      }
    } catch {
      // Backend might be starting up
    }
  }, [activeBatch]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Poll active batch while queued or processing
  useEffect(() => {
    if (
      !activeBatch ||
      (activeBatch.state !== "queued" && activeBatch.state !== "processing")
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const updated = await screeningApi.getBatchStatus(activeBatch.batch_id);
        setActiveBatch(updated);
        if (updated.state === "completed" || updated.state === "failed") {
          const allBatches = await screeningApi.listBatches();
          setBatchHistory(allBatches);
        }
      } catch {
        // Ignore transient network errors
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [activeBatch]);

  const handleSelectBatch = async (batchId: string) => {
    if (!batchId) return;
    try {
      const job = await screeningApi.getBatchStatus(batchId);
      setActiveBatch(job);
      setJobCriteria(job.job_criteria);
      setSelectedCandidate(null);
      setActiveNav("pipeline");
    } catch {
      // ignore
    }
  };

  const handleQuickStartRole = (presetKey: string) => {
    const preset = ROLE_PRESETS[presetKey];
    if (preset) {
      setJobCriteria({
        id: `job-${presetKey}`,
        title: preset.title,
        division: preset.division,
        description: preset.description,
        core_skills: [...preset.core_skills],
        nice_to_have_skills: [...preset.nice_to_have_skills],
        min_experience_years: preset.min_experience_years,
        education_requirement: preset.education_requirement,
        requires_portfolio: preset.requires_portfolio,
        weights: { ...preset.weights },
        shortlist_threshold: preset.shortlist_threshold,
        consider_threshold: preset.consider_threshold,
      });
    }
    setActiveNav("studio");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartMultiFile = async (
    files: File[],
    knockout: boolean,
    concurrency: number
  ) => {
    setIsSubmitting(true);
    try {
      const job = await screeningApi.startBatchUpload({
        files,
        jobCriteria,
        knockoutOnAdminFailure: knockout,
        concurrency,
        apiKey: apiKeyOverride,
        modelName: selectedModel,
      });
      setActiveBatch(job);
      setSelectedCandidate(null);
      setBatchHistory((prev) => [job, ...prev]);
      setActiveNav("pipeline");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartDriveFolder = async (
    folderUrl: string,
    knockout: boolean,
    concurrency: number
  ) => {
    setIsSubmitting(true);
    try {
      const job = await screeningApi.startBatchDriveFolder({
        folderUrl,
        jobCriteria,
        knockoutOnAdminFailure: knockout,
        concurrency,
        apiKey: apiKeyOverride,
        modelName: selectedModel,
      });
      setActiveBatch(job);
      setSelectedCandidate(null);
      setBatchHistory((prev) => [job, ...prev]);
      setActiveNav("pipeline");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartSpreadsheetFile = async (
    file: File,
    knockout: boolean,
    strictForm: boolean,
    adminProofRequired: boolean,
    concurrency: number
  ) => {
    setIsSubmitting(true);
    try {
      const job = await screeningApi.startBatchSpreadsheetFile({
        file,
        jobCriteria,
        knockoutOnAdminFailure: knockout,
        strictFormValidation: strictForm,
        adminProofRequired,
        concurrency,
        apiKey: apiKeyOverride,
        modelName: selectedModel,
      });
      setActiveBatch(job);
      setSelectedCandidate(null);
      setBatchHistory((prev) => [job, ...prev]);
      setActiveNav("pipeline");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartGoogleSheetUrl = async (
    spreadsheetUrl: string,
    knockout: boolean,
    strictForm: boolean,
    adminProofRequired: boolean,
    concurrency: number
  ) => {
    setIsSubmitting(true);
    try {
      const job = await screeningApi.startBatchGoogleSheet({
        spreadsheetUrl,
        jobCriteria,
        knockoutOnAdminFailure: knockout,
        strictFormValidation: strictForm,
        adminProofRequired,
        concurrency,
        apiKey: apiKeyOverride,
        modelName: selectedModel,
      });
      setActiveBatch(job);
      setSelectedCandidate(null);
      setBatchHistory((prev) => [job, ...prev]);
      setActiveNav("pipeline");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveReview = async (
    candidateId: string,
    review: ReviewerUpdateRequest
  ) => {
    if (!activeBatch) return;
    const updatedCand = await screeningApi.updateCandidateReview(
      activeBatch.batch_id,
      candidateId,
      review
    );
    setSelectedCandidate(updatedCand);
    setActiveBatch((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        results: prev.results.map((r) =>
          r.candidate_id === candidateId ? updatedCand : r
        ),
      };
    });
  };

  const isGeminiReady =
    Boolean(health?.gemini_api_key_configured) ||
    Boolean(apiKeyOverride.trim());

  return (
    <div className="min-h-screen flex flex-col text-slate-800 font-sans">
      {/* CLEAN TOP NAVBAR */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-indigo-100/80 shadow-[0_2px_12px_rgb(99,102,241,0.03)]">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
          {/* Brand Logo & Title */}
          <div
            onClick={() => setActiveNav("home")}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-500 text-white flex items-center justify-center shadow-sm shadow-indigo-500/20">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-800 leading-none">
                Seleksi CV Otomatis
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Smart Resume Screening
              </p>
            </div>
          </div>

          {/* Center Navigation */}
          <div className="flex items-center p-1 rounded-lg bg-indigo-50/70 border border-indigo-100/80">
            <button
              type="button"
              onClick={() => setActiveNav("home")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeNav === "home"
                  ? "bg-white text-indigo-600 shadow-2xs font-semibold"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>Beranda</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveNav("studio")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeNav === "studio"
                  ? "bg-white text-indigo-600 shadow-2xs font-semibold"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Mulai Seleksi</span>
            </button>

            <button
              type="button"
              disabled={!activeBatch}
              onClick={() => {
                if (activeBatch) setActiveNav("pipeline");
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all disabled:opacity-40 ${
                activeNav === "pipeline"
                  ? "bg-white text-indigo-600 shadow-2xs font-semibold"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Hasil Seleksi</span>
              {activeBatch && (
                <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-600 font-mono text-xs">
                  {activeBatch.stats.total_candidates}
                </span>
              )}
            </button>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {batchHistory.length > 0 && (
              <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50/40 px-2.5 py-1.5">
                <History className="w-3.5 h-3.5 text-indigo-400" />
                <select
                  value={activeBatch?.batch_id || ""}
                  onChange={(e) => handleSelectBatch(e.target.value)}
                  className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none max-w-[200px] truncate"
                >
                  {batchHistory.map((b) => (
                    <option key={b.batch_id} value={b.batch_id}>
                      {b.job_criteria.title} ({b.stats.total_candidates} CV)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200/80 bg-white hover:bg-indigo-50/50 hover:border-indigo-200 text-xs font-medium text-slate-600 hover:text-indigo-600 transition"
              title="Pengaturan Model AI & API Key"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pengaturan</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeNav === "home" ? (
          /* 1. HALAMAN PEMBUKA */
          <div className="space-y-12">
            {/* 1. HERO SECTION - OPEN CANVAS, NO BOX CONTAINER */}
            <section className="pt-2 pb-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                {/* Left Column */}
                <div className="lg:col-span-6 space-y-5 text-left">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Asisten Seleksi CV Otomatis</span>
                  </div>

                  <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
                    Menyeleksi Puluhan CV Kini{" "}
                    <span className="text-indigo-600">Lebih Cepat & Praktis</span>
                  </h1>

                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                    Tidak perlu lagi membuka ratusan file PDF satu per satu. Cukup masukkan berkas pelamar—sistem otomatis memeriksa kelengkapan berkas, menilai kesesuaian kriteria, dan menyusun rekap Excel siap unduh untuk tim Anda.
                  </p>

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveNav("studio")}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition shadow-sm shadow-indigo-600/20"
                    >
                      <span>Mulai Seleksi CV Sekarang</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {activeBatch ? (
                      <button
                        type="button"
                        onClick={() => setActiveNav("pipeline")}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 text-sm font-medium text-indigo-600 transition"
                      >
                        <FolderKanban className="w-4 h-4" />
                        <span>
                          Lihat Hasil Terakhir ({activeBatch.stats.total_candidates} CV)
                        </span>
                      </button>
                    ) : (
                      <a
                        href="#pilih-posisi"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-sm font-medium text-slate-600 hover:text-slate-900 transition"
                      >
                        <span>Lihat Contoh Posisi</span>
                      </a>
                    )}
                  </div>

                  <div className="pt-3 flex items-center gap-2 text-xs text-slate-500">
                    <Users className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>
                      Cocok untuk tim HR, kepanitiaan kampus, dan rekrutmen organisasi.
                    </span>
                  </div>
                </div>

                {/* Right Column: Cartoon Illustration 1 (Clean, unboxed) */}
                <div className="lg:col-span-6 flex justify-center">
                  <div className="w-full max-w-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/hero-screening.jpg"
                      alt="Ilustrasi seleksi CV"
                      className="w-full h-auto object-contain rounded-2xl"
                    />
                  </div>
                </div>
              </div>

              {/* 3 Value Pillars - Open, Clean, No Card Box Wrappers */}
              <div className="mt-12 pt-8 border-t border-slate-200/70 grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Pemeriksaan Berkas Otomatis</span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed pl-6">
                    Mendeteksi link Google Drive terkunci, format salah, hingga file PDF rusak atau kosong sebelum dinilai.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Penilaian Skor & Ringkasan</span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed pl-6">
                    Skor kecocokan 0–100 berdasarkan 4 dimensi, poin kelebihan, dan panduan pertanyaan wawancara.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <Download className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Export Hasil ke Excel (.xlsx)</span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed pl-6">
                    Rekap lengkap berformat tabel profesional dengan kolom keputusan HR, siap dibagikan ke seluruh tim.
                  </p>
                </div>
              </div>
            </section>

            {/* 2. CARA KERJA - OPEN PROGRESSION (NO CARD BOXES) */}
            <section id="cara-kerja" className="py-8 border-t border-slate-200/70 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
                    Alur Kerja Sederhana
                  </span>
                  <h2 className="text-2xl font-bold text-slate-900 mt-1">
                    3 Langkah Seleksi CV
                  </h2>
                </div>
                <p className="text-xs text-slate-500">
                  Proses otomatis yang intuitif tanpa konfigurasi rumit.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {[
                  {
                    step: "01",
                    title: "Tentukan Posisi & Kriteria",
                    desc: "Gunakan template posisi yang sudah siap atau sesuaikan bobot keahlian dan kualifikasi yang Anda butuhkan.",
                  },
                  {
                    step: "02",
                    title: "Masukkan Berkas Pelamar",
                    desc: "Pilih file PDF/ZIP dari komputer, tautan Google Drive publik, atau unggah tabel spreadsheet formulir pendaftaran.",
                  },
                  {
                    step: "03",
                    title: "Review Hasil & Unduh Laporan",
                    desc: "Kandidat otomatis diurutkan dari nilai tertinggi lengkap dengan status rekomendasi dan file Excel rekapitulasi.",
                  },
                ].map((item) => (
                  <div key={item.step} className="space-y-2 text-left">
                    <span className="font-mono text-2xl font-bold text-indigo-400">
                      {item.step}
                    </span>
                    <h3 className="text-base font-bold text-slate-800">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* 3. SPOTLIGHT KOLABORASI TIM (OPEN EDITORIAL LAYOUT) */}
            <section className="py-8 border-t border-slate-200/70">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                {/* Left: Cartoon Illustration 2 (100% matching style) */}
                <div className="lg:col-span-6 flex justify-center order-2 lg:order-1">
                  <div className="w-full max-w-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/team-collaboration.jpg"
                      alt="Ilustrasi wawancara kandidat oleh tim rekruter"
                      className="w-full h-auto object-contain rounded-2xl"
                    />
                  </div>
                </div>

                {/* Right: Narrative */}
                <div className="lg:col-span-6 space-y-4 text-left order-1 lg:order-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Kolaborasi Rekruter & Hiring Manager</span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
                    Keputusan Akhir Tetap{" "}
                    <span className="text-indigo-600">di Tangan Tim Anda</span>
                  </h2>

                  <p className="text-sm text-slate-600 leading-relaxed">
                    Sistem ini hadir untuk menghemat jam-jam administratif Anda—membaca tumpukan PDF, memverifikasi akses dokumen, dan mengekstrak keahlian. Waktu berharga tim dapat difokuskan untuk mengenal kepribadian kandidat dan mempersiapkan sesi wawancara yang berkualitas.
                  </p>

                  <div className="space-y-3 pt-2">
                    <div className="flex items-start gap-2.5 text-xs text-slate-600">
                      <CheckCircle2 className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-800">Panduan Wawancara Otomatis:</strong> Setiap profil kandidat dilengkapi daftar pertanyaan spesifik berdasarkan portofolio & riwayat kerjanya.
                      </span>
                    </div>

                    <div className="flex items-start gap-2.5 text-xs text-slate-600">
                      <CheckCircle2 className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-800">Keputusan & Catatan Internal:</strong> Tandai status Lolos atau Dipertimbangkan langsung di panel, otomatis tersinkronisasi ke file Excel.
                      </span>
                    </div>

                    <div className="flex items-start gap-2.5 text-xs text-slate-600">
                      <CheckCircle2 className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-800">Kriteria Penilaian Transparan:</strong> Pembobotan aspek pengalaman, skill, dan pendidikan yang konsisten meminimalisir bias subjektif.
                      </span>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveNav("studio")}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"
                    >
                      <span>Mulai Seleksi Sekarang</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* 4. TEMPLATE POSISI - CLEAN UNBOXED SECTION */}
            <section id="pilih-posisi" className="py-8 border-t border-slate-200/70 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
                    Template 1-Klik
                  </span>
                  <h2 className="text-2xl font-bold text-slate-900 mt-1">
                    Pilih Posisi untuk Mulai Cepat
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveNav("studio")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition"
                >
                  <span>Atur Kriteria Sendiri</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {Object.entries(ROLE_PRESETS).map(([key, preset]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleQuickStartRole(key)}
                    className="group text-left p-4 rounded-xl bg-white border border-slate-200/90 hover:border-indigo-400 hover:shadow-xs transition-all flex flex-col justify-between gap-3"
                  >
                    <div>
                      <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
                        {preset.tag}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900 mt-1 group-hover:text-indigo-600 transition">
                        {preset.shortLabel}
                      </h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                        {preset.core_skills.slice(0, 3).join(", ")}
                      </p>
                    </div>

                    <div className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 group-hover:translate-x-0.5 transition">
                      <span>Gunakan Template</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : activeNav === "studio" || !activeBatch ? (
          /* 2. FORM SELEKSI */
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white p-4 rounded-xl border border-indigo-100/80 shadow-[0_2px_12px_rgb(99,102,241,0.03)]">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-600">
                  <FileText className="w-3.5 h-3.5" />
                  Konfigurasi Posisi & Berkas CV
                </span>
                <h2 className="text-base font-bold tracking-tight text-slate-800 mt-1">
                  Atur Kriteria & Masukkan CV Pelamar
                </h2>
              </div>
              <p className="text-xs text-slate-500 max-w-md">
                Pilih template posisi di bawah atau masukkan kriteria sendiri, lalu unggah berkas CV.
              </p>
            </div>

            <NewBatchModal
              isOpen={true}
              inline={true}
              onClose={() => {
                if (activeBatch) setActiveNav("pipeline");
              }}
              jobCriteria={jobCriteria}
              onChangeJobCriteria={setJobCriteria}
              onStartMultiFileUpload={handleStartMultiFile}
              onStartDriveFolder={handleStartDriveFolder}
              onStartSpreadsheetFile={handleStartSpreadsheetFile}
              onStartGoogleSheetUrl={handleStartGoogleSheetUrl}
              isSubmitting={isSubmitting}
            />
          </div>
        ) : (
          /* 3. HASIL SELEKSI */
          <div className="space-y-4">
            {/* Header Posisi */}
            <div className="p-4 rounded-xl bg-white border border-indigo-100/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-[0_2px_12px_rgb(99,102,241,0.03)]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-100 text-xs font-semibold text-indigo-600">
                    {activeBatch.job_criteria.division || "Rekrutmen"}
                  </span>
                  <span className="text-xs text-slate-400">
                    Batas Direkomendasikan: &ge;
                    {activeBatch.job_criteria.shortlist_threshold}
                  </span>
                </div>
                <h2 className="text-base font-bold tracking-tight text-slate-800">
                  {activeBatch.job_criteria.title}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {activeBatch.job_criteria.core_skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200/70 text-xs font-medium text-slate-600"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveNav("studio")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-100 bg-indigo-50/50 hover:bg-indigo-100/70 text-xs font-semibold text-indigo-600 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Seleksi Baru
                </button>
                <a
                  href={screeningApi.getExportExcelUrl(activeBatch.batch_id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold transition shadow-sm shadow-indigo-500/20"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh Laporan (.xlsx)
                </a>
              </div>
            </div>

            {/* Candidate Pipeline */}
            <CandidateTable
              batchJob={activeBatch}
              selectedCandidateId={selectedCandidate?.candidate_id}
              onSelectCandidate={(cand) => setSelectedCandidate(cand)}
            />
          </div>
        )}
      </main>

      {/* CANDIDATE DETAIL SLIDE-OVER DRAWER */}
      <CandidateInspector
        candidate={selectedCandidate}
        onClose={() => setSelectedCandidate(null)}
        onSaveReview={handleSaveReview}
      />

      {/* SETTINGS MODAL */}
      {isSettingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-xs p-4"
          onClick={() => setIsSettingsOpen(false)}
        >
          <div
            className="bg-white border border-indigo-100 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Pengaturan Sistem
                </h3>
                <p className="text-xs text-slate-400">
                  Model AI penilai dan kunci otentikasi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Model AI Penilai
                </label>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-indigo-400"
                >
                  {GEMINI_MODEL_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    Kunci API Gemini (Opsional)
                  </label>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600">
                    <CheckCircle2 className="w-3 h-3" />
                    {isGeminiReady ? "Sudah Aktif" : "Belum Diisi"}
                  </span>
                </div>
                <input
                  type="password"
                  value={apiKeyOverride}
                  onChange={(e) => setApiKeyOverride(e.target.value)}
                  placeholder="Kosongkan jika sudah diatur di server..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:border-indigo-400"
                />
                <p className="text-xs text-slate-400 mt-1">
                  Jika dikosongkan, sistem otomatis memakai kunci bawaan server.
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold transition shadow-sm shadow-indigo-500/20"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

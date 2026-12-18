"use client";

import React, { useState } from "react";
import { BatchIngestionMode, JobCriteria } from "@/types/screening";
import {
  X,
  Upload,
  Folder,
  FileSpreadsheet,
  Trash2,
  ChevronDown,
  ChevronUp,
  Briefcase,
  CheckCircle2,
  Plus,
  FileText,
  Sparkles,
} from "lucide-react";

interface NewBatchModalProps {
  isOpen: boolean;
  inline?: boolean;
  onClose: () => void;
  jobCriteria: JobCriteria;
  onChangeJobCriteria: (updated: JobCriteria) => void;
  onStartMultiFileUpload: (
    files: File[],
    knockout: boolean,
    concurrency: number
  ) => Promise<void>;
  onStartDriveFolder: (
    folderUrl: string,
    knockout: boolean,
    concurrency: number
  ) => Promise<void>;
  onStartSpreadsheetFile: (
    file: File,
    knockout: boolean,
    strictForm: boolean,
    adminProofRequired: boolean,
    concurrency: number
  ) => Promise<void>;
  onStartGoogleSheetUrl: (
    sheetUrl: string,
    knockout: boolean,
    strictForm: boolean,
    adminProofRequired: boolean,
    concurrency: number
  ) => Promise<void>;
  isSubmitting: boolean;
}

export const ROLE_PRESETS: Record<
  string,
  Omit<JobCriteria, "id"> & { shortLabel: string; tag: string }
> = {
  admin: {
    shortLabel: "Staf Administrasi",
    tag: "Operasional",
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
  },
  creative: {
    shortLabel: "Desainer Grafis",
    tag: "Kreatif",
    title: "Graphic Designer & Content Creator",
    division: "Kreatif & Media Sosial",
    description:
      "Membuat desain visual kampanye media sosial, identitas brand, poster acara, dan konten kreatif yang komunikatif.",
    core_skills: [
      "Canva",
      "Adobe Illustrator",
      "Adobe Photoshop",
      "Figma",
      "Visual Branding",
    ],
    nice_to_have_skills: ["CapCut", "Motion Graphics", "Copywriting"],
    min_experience_years: 0,
    education_requirement:
      "Semua Jurusan (Diutamakan DKV / Desain / Komunikasi)",
    requires_portfolio: true,
    weights: {
      experience_relevance: 0.35,
      skills_match: 0.35,
      education_and_certifications: 0.1,
      soft_skills_and_presentation: 0.2,
    },
    shortlist_threshold: 75,
    consider_threshold: 60,
  },
  panitia: {
    shortLabel: "Kepanitiaan & Event",
    tag: "Organisasi",
    title: "Staf Kepanitiaan & Manajemen Acara",
    division: "Acara & Kemitraan",
    description:
      "Merancang konsep kegiatan, menjalin komunikasi dengan pembicara/mitra eksternal, serta berkolaborasi aktif dalam kepanitiaan.",
    core_skills: [
      "Manajemen Acara",
      "Komunikasi",
      "Kerja Tim",
      "Negosiasi",
      "Problem Solving",
    ],
    nice_to_have_skills: ["Sponsorship", "Public Speaking", "Humas"],
    min_experience_years: 0,
    education_requirement: "Mahasiswa Aktif / Fresh Graduate",
    requires_portfolio: false,
    weights: {
      experience_relevance: 0.35,
      skills_match: 0.35,
      education_and_certifications: 0.1,
      soft_skills_and_presentation: 0.2,
    },
    shortlist_threshold: 75,
    consider_threshold: 60,
  },
  backend: {
    shortLabel: "Software Engineer",
    tag: "Teknologi",
    title: "Backend / Fullstack Software Engineer",
    division: "Technology & Engineering",
    description:
      "Merancang, membangun, dan mengoptimalkan layanan REST API serta aplikasi web modern dengan arsitektur database yang terukur.",
    core_skills: ["Python", "FastAPI", "JavaScript", "PostgreSQL", "Git"],
    nice_to_have_skills: ["React", "Next.js", "Docker", "Cloud Deployment"],
    min_experience_years: 1,
    education_requirement: "S1 Teknik Informatika / Ilmu Komputer / Setara",
    requires_portfolio: false,
    weights: {
      experience_relevance: 0.35,
      skills_match: 0.35,
      education_and_certifications: 0.15,
      soft_skills_and_presentation: 0.15,
    },
    shortlist_threshold: 75,
    consider_threshold: 60,
  },
  data: {
    shortLabel: "Data & Riset",
    tag: "Analitik",
    title: "Data Analyst & Research Associate",
    division: "Data & Strategy",
    description:
      "Mengolah dataset operasional, menyusun visualisasi dashboard, serta menghasilkan insight berbasis analisis statistik.",
    core_skills: [
      "Python",
      "SQL",
      "Microsoft Excel",
      "Data Visualization",
      "Statistika",
    ],
    nice_to_have_skills: ["Tableau", "PowerBI", "Pandas"],
    min_experience_years: 0,
    education_requirement: "S1 Statistika / Matematika / Ekonomi / Informatika",
    requires_portfolio: false,
    weights: {
      experience_relevance: 0.35,
      skills_match: 0.35,
      education_and_certifications: 0.15,
      soft_skills_and_presentation: 0.15,
    },
    shortlist_threshold: 75,
    consider_threshold: 60,
  },
};

export default function NewBatchModal({
  isOpen,
  inline = false,
  onClose,
  jobCriteria,
  onChangeJobCriteria,
  onStartMultiFileUpload,
  onStartDriveFolder,
  onStartSpreadsheetFile,
  onStartGoogleSheetUrl,
  isSubmitting,
}: NewBatchModalProps) {
  const [ingestionMode, setIngestionMode] =
    useState<BatchIngestionMode>("multi_file_or_zip");
  const [activePresetKey, setActivePresetKey] = useState<string>("admin");
  const [skillInput, setSkillInput] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [driveFolderUrl, setDriveFolderUrl] = useState("");
  const [spreadsheetSourceType, setSpreadsheetSourceType] = useState<
    "file" | "gsheet"
  >("file");
  const [spreadsheetFile, setSpreadsheetFile] = useState<File | null>(null);
  const [googleSheetUrl, setGoogleSheetUrl] = useState("");
  const [strictFormValidation, setStrictFormValidation] = useState(true);
  const [adminProofRequired, setAdminProofRequired] = useState(false);
  const [knockoutOnAdminFailure, setKnockoutOnAdminFailure] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen && !inline) return null;

  const applyPreset = (key: string) => {
    const preset = ROLE_PRESETS[key];
    if (!preset) return;
    setActivePresetKey(key);
    onChangeJobCriteria({
      id: `job-${key}`,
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
  };

  const handleAddSkill = () => {
    const items = skillInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length === 0) return;
    const merged = Array.from(new Set([...jobCriteria.core_skills, ...items]));
    onChangeJobCriteria({
      ...jobCriteria,
      core_skills: merged,
    });
    setSkillInput("");
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    onChangeJobCriteria({
      ...jobCriteria,
      core_skills: jobCriteria.core_skills.filter((s) => s !== skillToRemove),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    try {
      if (ingestionMode === "multi_file_or_zip") {
        if (uploadedFiles.length === 0) {
          setLocalError(
            "Pilih minimal 1 berkas PDF atau arsip .zip terlebih dahulu."
          );
          return;
        }
        await onStartMultiFileUpload(uploadedFiles, knockoutOnAdminFailure, 4);
      } else if (ingestionMode === "drive_folder") {
        if (!driveFolderUrl.trim()) {
          setLocalError(
            "Masukkan tautan Folder atau File Google Drive terlebih dahulu."
          );
          return;
        }
        await onStartDriveFolder(
          driveFolderUrl.trim(),
          knockoutOnAdminFailure,
          4
        );
      } else {
        if (spreadsheetSourceType === "file") {
          if (!spreadsheetFile) {
            setLocalError(
              "Pilih berkas Spreadsheet (.xlsx atau .csv) terlebih dahulu."
            );
            return;
          }
          await onStartSpreadsheetFile(
            spreadsheetFile,
            knockoutOnAdminFailure,
            strictFormValidation,
            adminProofRequired,
            4
          );
        } else {
          if (!googleSheetUrl.trim()) {
            setLocalError("Masukkan tautan Google Sheets terlebih dahulu.");
            return;
          }
          await onStartGoogleSheetUrl(
            googleSheetUrl.trim(),
            knockoutOnAdminFailure,
            strictFormValidation,
            adminProofRequired,
            4
          );
        }
      }
      if (!inline) {
        onClose();
      }
    } catch (err: unknown) {
      setLocalError(
        err instanceof Error ? err.message : "Gagal memulai sesi seleksi CV."
      );
    }
  };

  const studioContent = (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Top Role Preset Picker Bar */}
      <div className="p-5 rounded-xl bg-white border border-indigo-100/80 shadow-[0_4px_20px_rgb(99,102,241,0.04)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
              <Sparkles className="w-3.5 h-3.5" />
              Template Cepat (1-Klik)
            </span>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih salah satu contoh posisi di bawah untuk mengisi standar kriteria otomatis, atau ubah sesuai kebutuhan Anda.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {Object.entries(ROLE_PRESETS).map(([key, preset]) => {
            const isSelected = activePresetKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? "bg-indigo-500 text-white border-indigo-500 shadow-md shadow-indigo-500/15"
                    : "bg-slate-50/70 text-slate-800 border-indigo-100/70 hover:bg-white hover:border-indigo-200"
                }`}
              >
                <span
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    isSelected ? "text-indigo-100" : "text-indigo-600"
                  }`}
                >
                  {preset.tag}
                </span>
                <span className="text-xs sm:text-sm font-bold leading-snug">
                  {preset.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT 7 COLUMNS: JOB & RUBRIC CONFIGURATION */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-indigo-100/80 p-6 space-y-5 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center font-mono text-xs font-bold">
                01
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Posisi & Kriteria Pelamar
                </h3>
                <p className="text-xs text-slate-500">
                  Digunakan sebagai panduan saat menilai kesesuaian isi CV
                </p>
              </div>
            </div>
            <Briefcase className="w-4 h-4 text-indigo-400" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Posisi / Jabatan
              </label>
              <input
                type="text"
                value={jobCriteria.title}
                onChange={(e) =>
                  onChangeJobCriteria({
                    ...jobCriteria,
                    title: e.target.value,
                  })
                }
                placeholder="Contoh: Staf Administrasi"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-indigo-400 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Divisi / Tim (Opsional)
              </label>
              <input
                type="text"
                value={jobCriteria.division || ""}
                onChange={(e) =>
                  onChangeJobCriteria({
                    ...jobCriteria,
                    division: e.target.value,
                  })
                }
                placeholder="Contoh: Operasional & Umum"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2 text-sm text-slate-800 focus:outline-none focus:border-indigo-400 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Deskripsi Tugas & Kriteria yang Diharapkan
            </label>
            <textarea
              rows={3}
              value={jobCriteria.description}
              onChange={(e) =>
                onChangeJobCriteria({
                  ...jobCriteria,
                  description: e.target.value,
                })
              }
              placeholder="Ceritakan tugas utama atau kriteria pelamar yang Anda harapkan dengan bahasa sehari-hari..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:border-indigo-400 transition leading-relaxed"
            />
          </div>

          {/* Interactive Skill Tag Pills */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Keahlian Utama yang Dicari
            </label>
            <div className="p-3 rounded-lg border border-slate-200/80 bg-slate-50/60 space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {jobCriteria.core_skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50/90 border border-indigo-200/70 text-xs font-medium text-indigo-700"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-indigo-400 hover:text-indigo-700"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddSkill();
                    }
                  }}
                  placeholder="Tambah keahlian lain (misal: Canva, Bahasa Inggris)..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-400"
                />
                <button
                  type="button"
                  onClick={handleAddSkill}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200/60 text-xs font-semibold hover:bg-indigo-100/80 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah
                </button>
              </div>
            </div>
          </div>

          {/* Portfolio toggle & Advanced Rubric Accordion */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={jobCriteria.requires_portfolio}
                onChange={(e) =>
                  onChangeJobCriteria({
                    ...jobCriteria,
                    requires_portfolio: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-slate-300 accent-indigo-500"
              />
              <span className="text-xs font-medium text-slate-700">
                Wajib melampirkan link Portofolio
              </span>
            </label>

            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              <span>Pengaturan Nilai Lanjutan (Opsional)</span>
              {showAdvanced ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {showAdvanced && (
            <div className="p-4 rounded-lg bg-indigo-50/40 border border-indigo-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Min. Pengalaman (Thn)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={jobCriteria.min_experience_years}
                  onChange={(e) =>
                    onChangeJobCriteria({
                      ...jobCriteria,
                      min_experience_years: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Batas Direkomendasikan
                </label>
                <input
                  type="number"
                  min={50}
                  max={95}
                  value={jobCriteria.shortlist_threshold}
                  onChange={(e) =>
                    onChangeJobCriteria({
                      ...jobCriteria,
                      shortlist_threshold: parseFloat(e.target.value) || 75,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Batas Dipertimbangkan
                </label>
                <input
                  type="number"
                  min={30}
                  max={85}
                  value={jobCriteria.consider_threshold}
                  onChange={(e) =>
                    onChangeJobCriteria({
                      ...jobCriteria,
                      consider_threshold: parseFloat(e.target.value) || 60,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-800"
                />
              </div>
            </div>
          )}
        </div>

        {/* RIGHT 5 COLUMNS: BATCH SOURCE INGESTION & LAUNCH */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-indigo-100/80 p-6 flex flex-col justify-between space-y-5 shadow-[0_4px_20px_rgb(99,102,241,0.04)]">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center font-mono text-xs font-bold">
                  02
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    Masukkan CV Pelamar
                  </h3>
                  <p className="text-xs text-slate-500">
                    Pilih metode input berkas yang paling praktis
                  </p>
                </div>
              </div>
              <FileText className="w-4 h-4 text-indigo-400" />
            </div>

            {/* 3 Mode Segmented Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100/80 border border-slate-200/60">
              {[
                {
                  id: "multi_file_or_zip" as const,
                  label: "PDF / ZIP",
                  icon: Upload,
                },
                {
                  id: "drive_folder" as const,
                  label: "Google Drive",
                  icon: Folder,
                },
                {
                  id: "spreadsheet" as const,
                  label: "Excel / Form",
                  icon: FileSpreadsheet,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = ingestionMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setIngestionMode(tab.id);
                      setLocalError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition ${
                      active
                        ? "bg-white text-indigo-600 shadow-2xs font-semibold"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Mode 1: Multi-PDF / ZIP */}
            {ingestionMode === "multi_file_or_zip" && (
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-indigo-200 hover:border-indigo-400 rounded-xl p-6 bg-indigo-50/30 hover:bg-indigo-50/60 cursor-pointer transition text-center">
                  <div className="w-10 h-10 rounded-lg bg-white border border-indigo-100 flex items-center justify-center mb-2.5 shadow-2xs text-indigo-500">
                    <Upload className="w-5 h-5" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">
                    Klik untuk memilih file .PDF atau .ZIP
                  </span>
                  <span className="text-xs text-slate-500 mt-1">
                    Bisa pilih banyak file PDF sekaligus dari komputer Anda
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.zip"
                    onChange={(e) => {
                      if (!e.target.files) return;
                      setUploadedFiles((prev) => [
                        ...prev,
                        ...Array.from(e.target.files!),
                      ]);
                    }}
                    className="hidden"
                  />
                </label>

                {uploadedFiles.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-indigo-600">
                        {uploadedFiles.length} berkas siap diseleksi
                      </span>
                      <button
                        type="button"
                        onClick={() => setUploadedFiles([])}
                        className="text-xs text-slate-400 hover:text-slate-600 underline"
                      >
                        Hapus semua
                      </button>
                    </div>
                    <div className="border border-slate-200/80 rounded-lg divide-y divide-slate-100 max-h-36 overflow-y-auto bg-slate-50/50">
                      {uploadedFiles.map((f, i) => (
                        <div
                          key={`${f.name}-${i}`}
                          className="px-3 py-1.5 flex items-center justify-between text-xs"
                        >
                          <span className="truncate text-slate-700 font-medium">
                            {f.name}{" "}
                            <span className="text-slate-400 font-mono text-xs">
                              ({(f.size / 1024).toFixed(0)} KB)
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setUploadedFiles((prev) =>
                                prev.filter((_, idx) => idx !== i)
                              )
                            }
                            className="text-slate-400 hover:text-rose-500 p-0.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mode 2: Google Drive Folder / File */}
            {ingestionMode === "drive_folder" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Link Folder atau File Google Drive
                  </label>
                  <input
                    type="url"
                    value={driveFolderUrl}
                    onChange={(e) => setDriveFolderUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-400"
                  />
                </div>
                <div className="p-3.5 rounded-lg bg-indigo-50/50 border border-indigo-100/80 text-xs text-slate-600 leading-relaxed">
                  Pastikan akses folder sudah diatur ke{" "}
                  <strong className="text-indigo-700">
                    &quot;Siapa saja yang memiliki link&quot; (Anyone with the link)
                  </strong>{" "}
                  agar seluruh PDF di dalamnya dapat dibaca otomatis.
                </div>
              </div>
            )}

            {/* Mode 3: Spreadsheet / Google Form */}
            {ingestionMode === "spreadsheet" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSpreadsheetSourceType("file")}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition ${
                      spreadsheetSourceType === "file"
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : "bg-slate-50 text-slate-500 border-slate-200"
                    }`}
                  >
                    Upload .xlsx / .csv
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpreadsheetSourceType("gsheet")}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition ${
                      spreadsheetSourceType === "gsheet"
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : "bg-slate-50 text-slate-500 border-slate-200"
                    }`}
                  >
                    Link Google Sheets
                  </button>
                </div>

                {spreadsheetSourceType === "file" ? (
                  <div className="p-3.5 rounded-lg border border-indigo-100 bg-indigo-50/30 space-y-1.5">
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) =>
                        setSpreadsheetFile(
                          e.target.files?.[0] ? e.target.files[0] : null
                        )
                      }
                      className="w-full text-xs text-slate-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-md file:border file:border-indigo-200 file:bg-white file:text-xs file:font-semibold file:text-indigo-600"
                    />
                    <p className="text-xs text-slate-500">
                      Kolom Nama, Kampus, Posisi, Link CV, & Portofolio dikenali otomatis.
                    </p>
                  </div>
                ) : (
                  <input
                    type="url"
                    value={googleSheetUrl}
                    onChange={(e) => setGoogleSheetUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-400"
                  />
                )}

                <div className="space-y-1.5 pt-1 text-xs text-slate-600">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={strictFormValidation}
                      onChange={(e) =>
                        setStrictFormValidation(e.target.checked)
                      }
                      className="accent-indigo-500 rounded"
                    />
                    <span>Periksa kelengkapan biodata formulir</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adminProofRequired}
                      onChange={(e) => setAdminProofRequired(e.target.checked)}
                      className="accent-indigo-500 rounded"
                    />
                    <span>Periksa kolom bukti syarat administrasi</span>
                  </label>
                </div>
              </div>
            )}

            {/* Soft Info Box */}
            <div className="p-3.5 rounded-lg bg-slate-50/80 border border-slate-200/60 space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">
                Yang akan dikerjakan otomatis:
              </div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Membaca seluruh isi PDF & mengecek akses link Drive</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Menilai kecocokan kandidat & merangkum kelebihan</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Menyiapkan tabel hasil & laporan Excel (.xlsx)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer">
              <input
                type="checkbox"
                checked={knockoutOnAdminFailure}
                onChange={(e) => setKnockoutOnAdminFailure(e.target.checked)}
                className="accent-indigo-500 rounded"
              />
              <span>Lewati penilaian AI jika berkas CV terkunci/kosong</span>
            </label>

            {localError && (
              <div className="p-3 rounded-lg border border-rose-200 bg-rose-50/70 text-xs font-medium text-rose-700">
                {localError}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 px-5 rounded-lg bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold transition flex items-center justify-center gap-2 shadow-sm shadow-indigo-500/20"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? "Sedang Memulai Seleksi..."
                  : "Mulai Seleksi CV Sekarang"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );

  if (inline) {
    return studioContent;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 backdrop-blur-xs p-4">
      <div className="bg-[#F8F9FE] border border-indigo-100 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200/70 flex items-center justify-between bg-white">
          <div>
            <h2 className="text-base font-bold text-slate-800">
              Mulai Sesi Seleksi CV Baru
            </h2>
            <p className="text-xs text-slate-500">
              Atur posisi lowongan dan pilih berkas CV kandidat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto flex-1">{studioContent}</div>
      </div>
    </div>
  );
}

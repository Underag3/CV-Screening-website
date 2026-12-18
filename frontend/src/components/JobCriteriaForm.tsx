"use client";

import React, { useState } from "react";
import { JobCriteria } from "@/types/screening";
import {
  Briefcase,
  Sliders,
  Sparkles,
  CheckSquare,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface JobCriteriaFormProps {
  jobCriteria: JobCriteria;
  onChange: (updated: JobCriteria) => void;
}

const ROLE_PRESETS: Record<string, Omit<JobCriteria, "id">> = {
  backend: {
    title: "Backend Software Engineer",
    division: "Technology & Engineering",
    description:
      "Merancang, membangun, dan mengoptimalkan layanan REST API serta arsitektur backend berkinerja tinggi menggunakan Python/FastAPI dan database relasional.",
    core_skills: ["Python", "FastAPI", "PostgreSQL", "REST API", "Git"],
    nice_to_have_skills: ["Docker", "Redis", "CI/CD", "Cloud Deployment"],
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
  creative: {
    title: "Graphic Designer & Content Creator",
    division: "Creative & Branding",
    description:
      "Membuat aset desain visual kampanye media sosial, identitas brand, dan konten kreatif yang menarik audiens.",
    core_skills: [
      "Adobe Illustrator",
      "Adobe Photoshop",
      "Figma",
      "Canva",
      "Typography",
    ],
    nice_to_have_skills: ["Motion Graphics", "CapCut", "After Effects", "Copywriting"],
    min_experience_years: 0,
    education_requirement: "Semua Jurusan (Diutamakan DKV / Desain / Ilmu Komunikasi)",
    requires_portfolio: true,
    weights: {
      experience_relevance: 0.35,
      skills_match: 0.35,
      education_and_certifications: 0.10,
      soft_skills_and_presentation: 0.20,
    },
    shortlist_threshold: 75,
    consider_threshold: 60,
  },
  data: {
    title: "Data Analyst & AI Specialist",
    division: "Data & Analytics",
    description:
      "Mengolah dataset skala besar, membangun dashboard analitik, serta melakukan eksplorasi statistik dan pemodelan machine learning.",
    core_skills: ["Python", "SQL", "Pandas", "Data Visualization", "Statistics"],
    nice_to_have_skills: ["PowerBI", "Tableau", "Scikit-Learn", "BigQuery"],
    min_experience_years: 1,
    education_requirement: "S1 Statistika / Matematika / Informatika / Sistem Informasi",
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

export default function JobCriteriaForm({
  jobCriteria,
  onChange,
}: JobCriteriaFormProps) {
  const [showAdvancedWeights, setShowAdvancedWeights] = useState(false);
  const [coreSkillsInput, setCoreSkillsInput] = useState(
    jobCriteria.core_skills.join(", ")
  );
  const [niceSkillsInput, setNiceSkillsInput] = useState(
    jobCriteria.nice_to_have_skills.join(", ")
  );

  const applyPreset = (key: string) => {
    const preset = ROLE_PRESETS[key];
    if (!preset) return;
    setCoreSkillsInput(preset.core_skills.join(", "));
    setNiceSkillsInput(preset.nice_to_have_skills.join(", "));
    onChange({
      id: `job-${key}`,
      ...preset,
    });
  };

  const handleSkillsBlur = () => {
    const core = coreSkillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const nice = niceSkillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    onChange({
      ...jobCriteria,
      core_skills: core,
      nice_to_have_skills: nice,
    });
  };

  const totalWeightPercent = Math.round(
    (jobCriteria.weights.experience_relevance +
      jobCriteria.weights.skills_match +
      jobCriteria.weights.education_and_certifications +
      jobCriteria.weights.soft_skills_and_presentation) *
      100
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Kriteria Lowongan & Rubrik Penilaian
            </h2>
            <p className="text-xs text-slate-500">
              Parameter ini digunakan oleh Tier 1 (Admin) & Tier 2/3 (Gemini AI)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500 mr-1 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Preset:
          </span>
          <button
            type="button"
            onClick={() => applyPreset("backend")}
            className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 transition"
          >
            Backend Eng
          </button>
          <button
            type="button"
            onClick={() => applyPreset("creative")}
            className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 transition"
          >
            Creative / Desain
          </button>
          <button
            type="button"
            onClick={() => applyPreset("data")}
            className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 transition"
          >
            Data Analyst
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Posisi / Nama Jabatan *
          </label>
          <input
            type="text"
            value={jobCriteria.title}
            onChange={(e) =>
              onChange({ ...jobCriteria, title: e.target.value })
            }
            placeholder="Contoh: Backend Engineer"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Divisi / Departemen
          </label>
          <input
            type="text"
            value={jobCriteria.division || ""}
            onChange={(e) =>
              onChange({ ...jobCriteria, division: e.target.value })
            }
            placeholder="Contoh: Technology & Engineering"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Deskripsi Pekerjaan & Tanggung Jawab Utama *
        </label>
        <textarea
          rows={3}
          value={jobCriteria.description}
          onChange={(e) =>
            onChange({ ...jobCriteria, description: e.target.value })
          }
          placeholder="Jelaskan tanggung jawab dan ekspektasi peran..."
          className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Core Hard Skills (Wajib, pisahkan dengan koma)
          </label>
          <input
            type="text"
            value={coreSkillsInput}
            onChange={(e) => setCoreSkillsInput(e.target.value)}
            onBlur={handleSkillsBlur}
            placeholder="Python, FastAPI, SQL, Git"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nice-to-Have Skills (Nilai Tambah, pisahkan dengan koma)
          </label>
          <input
            type="text"
            value={niceSkillsInput}
            onChange={(e) => setNiceSkillsInput(e.target.value)}
            onBlur={handleSkillsBlur}
            placeholder="Docker, Redis, AWS"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Pengalaman Minimal (Tahun)
          </label>
          <input
            type="number"
            min={0}
            step={0.5}
            value={jobCriteria.min_experience_years}
            onChange={(e) =>
              onChange({
                ...jobCriteria,
                min_experience_years: parseFloat(e.target.value) || 0,
              })
            }
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Kualifikasi Pendidikan
          </label>
          <input
            type="text"
            value={jobCriteria.education_requirement || ""}
            onChange={(e) =>
              onChange({
                ...jobCriteria,
                education_requirement: e.target.value,
              })
            }
            placeholder="S1 Informatika / Semua Jurusan"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="pt-4">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={jobCriteria.requires_portfolio}
              onChange={(e) =>
                onChange({
                  ...jobCriteria,
                  requires_portfolio: e.target.checked,
                })
              }
              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-xs font-medium text-slate-700 flex items-center gap-1">
              <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
              Wajib Lampirkan Link Portofolio
            </span>
          </label>
        </div>
      </div>

      {/* Collapsible Rubric Weights & Thresholds */}
      <div className="pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setShowAdvancedWeights(!showAdvancedWeights)}
          className="flex items-center justify-between w-full text-xs font-semibold text-slate-600 hover:text-indigo-600 py-1.5 transition"
        >
          <span className="flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-indigo-600" />
            Pengaturan Bobot Rubrik Tier 2 & Threshold Kelulusan (Total Bobot:{" "}
            {totalWeightPercent}%)
          </span>
          {showAdvancedWeights ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {showAdvancedWeights && (
          <div className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pengalaman & Proyek (
                  {Math.round(jobCriteria.weights.experience_relevance * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={jobCriteria.weights.experience_relevance}
                  onChange={(e) =>
                    onChange({
                      ...jobCriteria,
                      weights: {
                        ...jobCriteria.weights,
                        experience_relevance: parseFloat(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hard Skills & Tools (
                  {Math.round(jobCriteria.weights.skills_match * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={jobCriteria.weights.skills_match}
                  onChange={(e) =>
                    onChange({
                      ...jobCriteria,
                      weights: {
                        ...jobCriteria.weights,
                        skills_match: parseFloat(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pendidikan & Sertifikasi (
                  {Math.round(
                    jobCriteria.weights.education_and_certifications * 100
                  )}
                  %)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={0.5}
                  step={0.05}
                  value={jobCriteria.weights.education_and_certifications}
                  onChange={(e) =>
                    onChange({
                      ...jobCriteria,
                      weights: {
                        ...jobCriteria.weights,
                        education_and_certifications: parseFloat(
                          e.target.value
                        ),
                      },
                    })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Soft Skills & Kerapian CV (
                  {Math.round(
                    jobCriteria.weights.soft_skills_and_presentation * 100
                  )}
                  %)
                </label>
                <input
                  type="range"
                  min={0.05}
                  max={0.5}
                  step={0.05}
                  value={jobCriteria.weights.soft_skills_and_presentation}
                  onChange={(e) =>
                    onChange({
                      ...jobCriteria,
                      weights: {
                        ...jobCriteria.weights,
                        soft_skills_and_presentation: parseFloat(
                          e.target.value
                        ),
                      },
                    })
                  }
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1">
                  Threshold Lolos / Shortlist (Skor &ge;{" "}
                  {jobCriteria.shortlist_threshold}%)
                </label>
                <input
                  type="number"
                  min={50}
                  max={95}
                  value={jobCriteria.shortlist_threshold}
                  onChange={(e) =>
                    onChange({
                      ...jobCriteria,
                      shortlist_threshold: parseFloat(e.target.value) || 75,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-amber-700 mb-1">
                  Threshold Dipertimbangkan / Consider (Skor &ge;{" "}
                  {jobCriteria.consider_threshold}%)
                </label>
                <input
                  type="number"
                  min={30}
                  max={85}
                  value={jobCriteria.consider_threshold}
                  onChange={(e) =>
                    onChange({
                      ...jobCriteria,
                      consider_threshold: parseFloat(e.target.value) || 60,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm bg-white"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React from "react";
import { BatchJobResponse } from "@/types/screening";
import {
  Users,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Award,
  Loader2,
} from "lucide-react";

interface SummaryStatsCardsProps {
  batchJob: BatchJobResponse;
}

export default function SummaryStatsCards({
  batchJob,
}: SummaryStatsCardsProps) {
  const { stats, state, progress_percent, current_item_label, error_message } =
    batchJob;

  const isRunning = state === "queued" || state === "processing";

  return (
    <div className="space-y-4">
      {/* Live Batch Progress Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            {isRunning ? (
              <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
            ) : state === "completed" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            )}
            <span className="text-sm font-semibold text-slate-900">
              Status Batch:{" "}
              {state === "completed"
                ? "Selesai"
                : state === "failed"
                ? "Gagal"
                : "Sedang Memproses..."}
            </span>
            <span className="text-xs text-slate-500">
              ({current_item_label || `${stats.processed_candidates}/${stats.total_candidates}`})
            </span>
          </div>

          <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full">
            {stats.processed_candidates} / {stats.total_candidates} Kandidat (
            {progress_percent}%)
          </span>
        </div>

        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 rounded-full ${
              state === "failed"
                ? "bg-rose-500"
                : state === "completed"
                ? "bg-emerald-500"
                : "bg-indigo-600"
            }`}
            style={{ width: `${Math.min(100, Math.max(0, progress_percent))}%` }}
          />
        </div>

        {error_message && (
          <p className="mt-2.5 text-xs font-medium text-rose-600 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
            {error_message}
          </p>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">Total Pelamar</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {stats.total_candidates}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 mb-1">
            <span className="text-xs font-semibold">Lolos (Shortlist)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700">
            {stats.shortlisted_count}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 bg-amber-50/30 p-4 shadow-sm">
          <div className="flex items-center justify-between text-amber-700 mb-1">
            <span className="text-xs font-semibold">Dipertimbangkan</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700">
            {stats.considered_count}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 bg-rose-50/20 p-4 shadow-sm">
          <div className="flex items-center justify-between text-rose-700 mb-1">
            <span className="text-xs font-semibold">Tidak Lolos</span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-rose-700">
            {stats.rejected_count}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 bg-slate-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-700 mb-1">
            <span className="text-xs font-semibold">Flag Administrasi</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800">
            {stats.admin_flagged_count}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200 bg-indigo-50/30 p-4 shadow-sm">
          <div className="flex items-center justify-between text-indigo-700 mb-1">
            <span className="text-xs font-semibold">Rata-rata Skor</span>
            <Award className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-indigo-700">
            {stats.average_score.toFixed(1)}%
          </p>
        </div>
      </div>
    </div>
  );
}

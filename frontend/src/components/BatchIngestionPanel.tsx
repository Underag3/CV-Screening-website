"use client";

import React, { useState } from "react";
import { BatchIngestionMode } from "@/types/screening";
import {
  UploadCloud,
  FolderGit2,
  FileSpreadsheet,
  Play,
  ShieldAlert,
  Cpu,
  Trash2,
  FileText,
  Link2,
} from "lucide-react";

interface BatchIngestionPanelProps {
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

export default function BatchIngestionPanel({
  onStartMultiFileUpload,
  onStartDriveFolder,
  onStartSpreadsheetFile,
  onStartGoogleSheetUrl,
  isSubmitting,
}: BatchIngestionPanelProps) {
  const [activeTab, setActiveTab] =
    useState<BatchIngestionMode>("multi_file_or_zip");

  // Mode A state
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);

  // Mode B state
  const [driveFolderUrl, setDriveFolderUrl] = useState("");

  // Mode C state
  const [spreadsheetSourceType, setSpreadsheetSourceType] = useState<
    "file" | "gsheet"
  >("file");
  const [spreadsheetFile, setSpreadsheetFile] = useState<File | null>(null);
  const [googleSheetUrl, setGoogleSheetUrl] = useState("");
  const [strictFormValidation, setStrictFormValidation] = useState(true);
  const [adminProofRequired, setAdminProofRequired] = useState(false);

  // Common batch execution settings
  const [knockoutOnAdminFailure, setKnockoutOnAdminFailure] = useState(true);
  const [concurrency, setConcurrency] = useState(4);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleFileSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const selected = Array.from(e.target.files);
    setUploadedFiles((prev) => [...prev, ...selected]);
    setLocalError(null);
  };

  const handleRemoveFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    try {
      if (activeTab === "multi_file_or_zip") {
        if (uploadedFiles.length === 0) {
          setLocalError(
            "Silakan pilih minimal 1 file .pdf atau .zip berisi kumpulan CV."
          );
          return;
        }
        await onStartMultiFileUpload(
          uploadedFiles,
          knockoutOnAdminFailure,
          concurrency
        );
      } else if (activeTab === "drive_folder") {
        if (!driveFolderUrl.trim()) {
          setLocalError("Silakan masukkan URL Folder atau File Google Drive.");
          return;
        }
        await onStartDriveFolder(
          driveFolderUrl.trim(),
          knockoutOnAdminFailure,
          concurrency
        );
      } else if (activeTab === "spreadsheet") {
        if (spreadsheetSourceType === "file") {
          if (!spreadsheetFile) {
            setLocalError(
              "Silakan unggah file Spreadsheet (.xlsx atau .csv) terlebih dahulu."
            );
            return;
          }
          await onStartSpreadsheetFile(
            spreadsheetFile,
            knockoutOnAdminFailure,
            strictFormValidation,
            adminProofRequired,
            concurrency
          );
        } else {
          if (!googleSheetUrl.trim()) {
            setLocalError("Silakan masukkan tautan publik Google Sheets.");
            return;
          }
          await onStartGoogleSheetUrl(
            googleSheetUrl.trim(),
            knockoutOnAdminFailure,
            strictFormValidation,
            adminProofRequired,
            concurrency
          );
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setLocalError(err.message);
      } else {
        setLocalError("Terjadi kesalahan saat memulai batch screening.");
      }
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-base font-semibold text-slate-900">
          2. Pilih Mode Batch Ingestion & Jalankan Screening
        </h2>
        <p className="text-xs text-slate-500">
          Mendukung unggah puluhan PDF/ZIP sekaligus, inspeksi folder Google
          Drive otomatis, atau pembacaan baris Spreadsheet/Google Form
        </p>
      </div>

      {/* Mode Selector Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-100 p-1.5 rounded-xl">
        <button
          type="button"
          onClick={() => {
            setActiveTab("multi_file_or_zip");
            setLocalError(null);
          }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition ${
            activeTab === "multi_file_or_zip"
              ? "bg-white text-indigo-600 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <UploadCloud className="w-4 h-4" />
          Opsi 1: Multi-PDF / ZIP
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("drive_folder");
            setLocalError(null);
          }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition ${
            activeTab === "drive_folder"
              ? "bg-white text-indigo-600 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FolderGit2 className="w-4 h-4" />
          Opsi 2: Link Google Drive
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("spreadsheet");
            setLocalError(null);
          }}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition ${
            activeTab === "spreadsheet"
              ? "bg-white text-indigo-600 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          Opsi 3: Spreadsheet / Form
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* TAB 1: MULTI-PDF OR ZIP */}
        {activeTab === "multi_file_or_zip" && (
          <div className="space-y-3">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-indigo-200 hover:border-indigo-400 rounded-2xl p-6 bg-indigo-50/30 cursor-pointer transition">
              <UploadCloud className="w-9 h-9 text-indigo-500 mb-2" />
              <span className="text-sm font-semibold text-slate-800">
                Klik untuk memilih file PDF atau arsip .ZIP
              </span>
              <span className="text-xs text-slate-500 mt-1">
                Bisa pilih banyak file .pdf sekaligus (Batch) atau 1 file .zip
                berisi puluhan CV
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.zip"
                onChange={handleFileSelection}
                className="hidden"
              />
            </label>

            {uploadedFiles.length > 0 && (
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-2 max-h-44 overflow-y-auto">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 px-1">
                  <span>{uploadedFiles.length} file siap diproses</span>
                  <button
                    type="button"
                    onClick={() => setUploadedFiles([])}
                    className="text-rose-600 hover:underline"
                  >
                    Hapus Semua
                  </button>
                </div>
                {uploadedFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200/80 text-xs"
                  >
                    <span className="flex items-center gap-2 truncate text-slate-700">
                      <FileText className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{f.name}</span>
                      <span className="text-slate-400">
                        ({(f.size / 1024).toFixed(0)} KB)
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(idx)}
                      className="text-slate-400 hover:text-rose-600 ml-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: GOOGLE DRIVE FOLDER / FILE */}
        {activeTab === "drive_folder" && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tautan Folder atau File Google Drive Publik *
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
                <input
                  type="url"
                  value={driveFolderUrl}
                  onChange={(e) => setDriveFolderUrl(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz..."
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Jika Anda memasukkan link <strong>Folder Google Drive</strong>{" "}
                dengan akses <em>&quot;Anyone with the link&quot;</em>, sistem
                otomatis menginspeksi dan mengunduh seluruh file PDF di dalamnya.
              </p>
            </div>
          </div>
        )}

        {/* TAB 3: SPREADSHEET / GOOGLE SHEETS */}
        {activeTab === "spreadsheet" && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSpreadsheetSourceType("file")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  spreadsheetSourceType === "file"
                    ? "bg-indigo-50 border-indigo-200 text-indigo-700"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                Upload File Excel (.xlsx) / CSV
              </button>
              <button
                type="button"
                onClick={() => setSpreadsheetSourceType("gsheet")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  spreadsheetSourceType === "gsheet"
                    ? "bg-indigo-50 border-indigo-200 text-indigo-700"
                    : "bg-white border-slate-200 text-slate-600"
                }`}
              >
                Tautan Live Google Sheets
              </button>
            </div>

            {spreadsheetSourceType === "file" ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilih File Respon Formulir (.xlsx / .csv) *
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) =>
                    setSpreadsheetFile(
                      e.target.files && e.target.files[0]
                        ? e.target.files[0]
                        : null
                    )
                  }
                  className="w-full text-xs text-slate-700 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  URL Google Sheets Respon Formulir *
                </label>
                <input
                  type="url"
                  value={googleSheetUrl}
                  onChange={(e) => setGoogleSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={strictFormValidation}
                  onChange={(e) => setStrictFormValidation(e.target.checked)}
                  className="rounded text-indigo-600"
                />
                Validasi Kelengkapan Kolom Wajib Form (Nama, WA, Email, Instansi)
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminProofRequired}
                  onChange={(e) => setAdminProofRequired(e.target.checked)}
                  className="rounded text-indigo-600"
                />
                Wajib Cek Kolom Bukti Administrasi (Follow/Twibbon/Share)
              </label>
            </div>
          </div>
        )}

        {/* Batch Settings Bar */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={knockoutOnAdminFailure}
              onChange={(e) => setKnockoutOnAdminFailure(e.target.checked)}
              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                Tier 1 Knockout Filter (Hemat Token Gemini)
              </span>
              <p className="text-xs text-slate-500">
                Lewati panggilan AI jika file CV tidak ada, rusak, atau akses
                Drive dikunci
              </p>
            </div>
          </label>

          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-medium text-slate-700">
              Worker Paralel:
            </span>
            <select
              value={concurrency}
              onChange={(e) => setConcurrency(parseInt(e.target.value, 10))}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
            >
              <option value={1}>1 CV (Sequential)</option>
              <option value={2}>2 CV Paralel</option>
              <option value={4}>4 CV Paralel (Recommended)</option>
              <option value={6}>6 CV Paralel</option>
            </select>
          </div>
        </div>

        {localError && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {localError}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold text-sm shadow-sm transition"
        >
          <Play className="w-4 h-4 fill-current" />
          {isSubmitting
            ? "Memulai Batch Screening..."
            : "Mulai Proses Batch Screening"}
        </button>
      </form>
    </div>
  );
}

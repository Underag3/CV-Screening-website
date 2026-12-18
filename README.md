# CV Screening Automation (FastAPI + Next.js + Google Gemini AI)

Sistem otomasi penyaringan CV (*Resume Screening*) berbasis **3-Tier Evaluation** yang menggabungkan validasi administrasi cepat, penilaian rubrik terbobot 4 dimensi, serta analisis kualitatif menggunakan **Google Gemini API**.

---

## Fitur Utama

1. **3 Mode Batch Ingestion**:
   - **Mode A (Multi-PDF / ZIP)**: Unggah puluhan file `.pdf` sekaligus atau satu file arsip `.zip` berisi kumpulan CV.
   - **Mode B (Google Drive Folder / File)**: Masukkan tautan folder publik Google Drive, sistem akan otomatis menginspeksi dan mengunduh seluruh file PDF di dalamnya.
   - **Mode C (Spreadsheet / Google Sheets)**: Unggah file `.xlsx` / `.csv` atau masukkan tautan publik Google Sheets respon formulir pendaftaran dengan deteksi kolom otomatis.
2. **Arsitektur 3-Tier Evaluation**:
   - **Tier 1 (Administrative Knockout)**: Deteksi otomatis CV tidak ada (`MISSING_CV`), tautan berupa folder (`CV_LINK_IS_FOLDER`), izin Drive terkunci (`ACCESS_DENIED`), teks terlalu pendek/hasil scan (`TEXT_TOO_SHORT`), serta validasi portofolio wajib untuk divisi kreatif (`MISSING_PORTFOLIO_FOR_CREATIVE`).
   - **Tier 2 (Weighted Rubric Scoring 0-100%)**: Evaluasi terstruktur pada 4 dimensi: Relevansi Pengalaman & Proyek (35%), Hard Skills & Tools (35%), Pendidikan & Sertifikasi (15%), serta Soft Skills & Kerapian CV (15%).
   - **Tier 3 (Qualitative AI Insights)**: Ringkasan eksekutif, *Top Strengths*, *Potential Gaps / Red Flags*, dan rekomendasi pertanyaan wawancara spesifik per kandidat.
3. **Human-in-the-Loop & Audit-Ready Excel Export**:
   - Rekruter dapat menambahkan catatan dan keputusan akhir pada dashboard yang langsung tersinkronisasi ke laporan Excel (`.xlsx`) 3-sheet (`hasil_screening`, `ai_detailed_breakdown`, `ringkasan_eksekutif`).

---

## Struktur Proyek

```text
├── backend/                  # FastAPI + PyMuPDF + Google GenAI SDK
│   ├── app/
│   │   ├── api/              # REST API Endpoints (Single & Batch Screening)
│   │   ├── core/             # Konfigurasi & Environment Settings
│   │   ├── models/           # Pydantic v2 Schemas & Structured Output
│   │   ├── services/         # PDF Parser, Drive Service, Admin & Gemini Screener, Excel Exporter
│   │   └── main.py           # Entrypoint FastAPI
│   ├── tests/                # Unit & Integration Tests (pytest)
│   ├── requirements.txt
│   └── .env.example
├── frontend/                 # Next.js 14 (App Router) + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── app/              # Halaman Dashboard Utama
│   │   ├── components/       # JobCriteriaForm, BatchIngestionPanel, CandidateTable, DetailModal
│   │   ├── lib/              # Typed API Client
│   │   └── types/            # TypeScript Interfaces
│   └── package.json
└── docs/
    └── PRD.md                # Product Requirement Document
```

---

## Cara Menjalankan Proyek

### 1. Menjalankan Backend (FastAPI)

```powershell
cd backend
# Buat virtual environment (jika belum ada)
py -3.13 -m venv .venv

# Install dependensi
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Salin konfigurasi .env dan masukkan GEMINI_API_KEY Anda
Copy-Item .env.example .env

# Jalankan server FastAPI di port 8000
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
Dokumentasi interaktif Swagger dapat diakses di `http://127.0.0.1:8000/docs`.

### 2. Menjalankan Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev
```
Buka dashboard web di `http://localhost:3000`. Anda juga dapat memasukkan `GEMINI_API_KEY` langsung melalui tombol **"Set Gemini API Key"** di bagian atas dashboard.

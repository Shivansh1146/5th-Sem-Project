# AcadIQ — Full-Stack RAG Academic Query Assistant

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61dafb?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/TypeScript-6.0-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 6" />
  <img src="https://img.shields.io/badge/Express-5-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License" />
</p>

> **Complete Full-Stack Application (Frontend + Express RAG Backend) — Live at [acadiq-galgotias.onrender.com](https://acadiq-galgotias.onrender.com)**
> A **Galgotias University, Greater Noida** academic knowledge assistant built with **React 19**, **TypeScript**, **Tailwind CSS v4**, and an **Express 5** REST API backend with **JWT authentication**, **PDF / DOCX / TXT parsing**, **page-aware retrieval & citation highlighting**, **role-based access control (RBAC)**, and an **admin analytics & document management portal**.

> **Production Auth Status (Updated: Dec 2026):** Login and signup are verified working on **https://acadiq-galgotias.onrender.com**. If you see `Failed to fetch`, it is usually a frontend-to-backend URL mismatch (not invalid credentials).

---

## Table of Contents

- [1. Overview](#1-overview)
- [2. Complete Feature Matrix](#2-complete-feature-matrix)
- [3. System Architecture](#3-system-architecture)
- [4. Tech Stack](#4-tech-stack)
- [5. Prerequisites & Installation](#5-prerequisites--installation)
- [6. Environment Variables](#6-environment-variables)
- [7. Running Frontend & Backend](#7-running-frontend--backend)
- [8. Demo Accounts & Authentication Flow](#8-demo-accounts--authentication-flow)
- [9. Role-Based Access Control (RBAC)](#9-role-based-access-control-rbac)
- [10. RAG Indexing & Retrieval Pipeline](#10-rag-indexing--retrieval-pipeline)
- [11. Complete REST API Reference](#11-complete-rest-api-reference)
- [12. Design System](#12-design-system)
- [13. Project Structure](#13-project-structure)
- [14. Mock Mode vs. Real Backend Mode](#14-mock-mode-vs-real-backend-mode)
- [15. Academic & Presentation Documentation](#15-academic--presentation-documentation)
- [16. Troubleshooting](#16-troubleshooting)
- [17. Deployment (Render / Vercel)](#17-deployment-render--vercel)
- [18. License](#18-license)

---

## 1. Overview

Universities publish academic rules, syllabi, exam circulars, fee deadlines, hostel policies, and placement criteria across dozens of PDFs, Word documents, and text notices. **AcadIQ** centralizes these documents into an authenticated, searchable knowledge base where:

- **Students** ask natural-language questions, filter by category/department/semester, get structured Markdown answers with confidence ratings and clickable page-level source citations, inspect highlighted excerpts in the Source Panel, preview/download full source documents, and rate answers.
- **Administrators** upload PDF, DOCX, and TXT files (up to 50 MB), manage and re-index documents with pagination/sorting/filtering, and monitor system usage via an Analytics Dashboard (KPIs, query trends, category breakdowns, feedback split, and low-confidence questions).

---

## 2. Complete Feature Matrix

### Student & Shared Capabilities

- **Authentication & Account Management**
  - JWT-based Sign In, Sign Up, Forgot/Reset Password, and persistent session verification (`/api/v1/auth/me`).
  - Profile management (name, email, department) and email notification toggle persisted on the backend.
- **ChatGPT-Inspired Conversational Interface**
  - Streaming answer animation, rich Markdown rendering (`react-markdown` + `remark-gfm`), suggested starter prompts, and multi-turn conversation history.
  - Sidebar search, create chat, inline rename, delete chat, and **Clear All Chat History** in Settings.
  - Granular query filters: **Category**, **Department**, and **Semester**.
  - **Regenerate** response without creating duplicate user messages, **Copy** answer, and **Thumbs Up / Down** feedback persisted to analytics.
- **Verifiable Citations & Document Viewer**
  - Interactive **Citation Chips** showing document name, page number, and relevance score.
  - Slide-out **Source Panel** displaying the matched passage with highlighted text and score bar.
  - **View Full Document** modal showing extracted page-by-page text and **Download Original** file button.
- **Theming**
  - **Light**, **Dark**, and **System** themes isolated independently per Student and Admin session.

### Admin Capabilities

- **Document Management Center** (`/admin/documents` or `/documents`)
  - Drag-and-drop multi-file uploader (`PDF`, `DOCX`, `TXT` up to 50 MB) with progress bar, Category, Department, and optional Semester tagging.
  - Server-side text extraction (`pdf-parse` v2 for PDFs with page count & per-page text, `mammoth` for DOCX, UTF-8 reader for TXT).
  - Searchable, sortable, filterable, and paginated document index table.
  - View extracted document content, download original file, one-click **Re-index**, and delete document (removes file from disk + index).
- **Analytics Dashboard** (`/admin/analytics` or `/analytics`)
  - **5 KPI Cards:** Total Queries, Active Users, Documents Indexed, Avg Response Time (`s`), and Satisfaction Rate (`%`).
  - **Charts (`Recharts`):** Queries Over Time (line chart), Feedback Distribution (donut chart), and Queries by Category (horizontal bar chart).
  - **Quality Tables:** Top Asked Questions and Unanswered / Low Confidence Questions needing attention.

---

## 3. System Architecture

```mermaid
graph TD
    U[Student / Admin Browser] -->|React 19 + Vite| FE[Frontend SPA]
    FE -->|Zustand Persist| ST[Auth, Role Session & Theme Stores]
    FE -->|TanStack Query| API[src/services/api.ts]

    API -->|VITE_USE_MOCK=true| MOCK[In-Browser Mock Engine]
    API -->|VITE_USE_MOCK=false + JWT Bearer| BE[Express 5 REST API :8000]

    BE -->|Zod Validation + bcryptjs + JWT| AUTH[Auth & RBAC Middleware]
    BE -->|Multer + pdf-parse + mammoth| EXT[Document Extractor & Chunker]
    EXT -->|Page-Indexed Chunks| DB[(server/data/database.json)]
    EXT -->|Original Files| FS[(server/uploads/)]
    BE -->|Keyword + Phrase Scorer| RAG[RAG Answer & Citation Synthesizer]
    RAG --> DB
```

---

## 4. Tech Stack

### Frontend

- **Framework:** React 19, TypeScript 6, Vite 8
- **Routing:** React Router v7
- **State & Data Fetching:** Zustand v5 (with `persist`), TanStack Query v5
- **Styling & UI:** Tailwind CSS v4, Radix UI (`Dialog`, `DropdownMenu`, `Tooltip`), Framer Motion, Lucide React
- **Forms & Validation:** React Hook Form + Zod (`@hookform/resolvers`)
- **Charts, Markdown & Uploads:** Recharts, `react-markdown`, `remark-gfm`, `react-dropzone`

### Backend

- **Server:** Node.js (v24+ / v18+), Express 5, CORS
- **Auth & Security:** `jsonwebtoken` (7-day JWTs), `bcryptjs` password hashing, `zod` request validation
- **File Upload & Parsing:** `multer` (50 MB limit), `pdf-parse` v2 (`PDFParse`), `mammoth` (DOCX)
- **Storage:** Serialized JSON datastore (`server/data/database.json`) and local upload directory (`server/uploads/`)

---

## 5. Prerequisites & Installation

### Prerequisites

- **Node.js** `v20.12+` or `v24+` (uses native `process.loadEnvFile` if `.env` is present; Node `v24.18.0` tested)
- **npm** (comes with Node.js)

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/Shivansh1146/5th-Sem-Project.git
cd 5th-Sem-Project

# 2. Install dependencies
npm install

# 3. Create your .env file (if not already present)
cp .env.example .env
```

---

## 6. Environment Variables

Configure `.env` in the project root (matches `.env.example`):

```env
# Set to "false" to use the real Express backend, or "true" for frontend-only mock mode
VITE_USE_MOCK=false

# Backend API base URL consumed by Vite frontend
VITE_API_BASE_URL=http://localhost:8000/api/v1

# Express server configuration
PORT=8000
JWT_SECRET=replace-with-a-long-random-secret
DATA_DIR=server/data
UPLOAD_DIR=server/uploads

# Optional: MongoDB Atlas persistence (falls back to server/data/database.json if unset)
MONGODB_URI=
MONGODB_DB=acadiq
```

> **Note:** On production deployments, always set `JWT_SECRET` to a strong random string.

### Production (Render/Vercel) Recommended Values

```env
VITE_USE_MOCK=false

# If frontend and backend are deployed on different services/domains:
VITE_API_BASE_URL=https://acadiq-galgotias.onrender.com/api/v1

# If using a single full-stack Render service that serves both SPA and API:
# VITE_API_BASE_URL can be omitted and the app will use /api/v1 automatically.
```

---

## 7. Running Frontend & Backend

Open **two terminals** in the project root:

**Terminal 1 — Start the Backend API Server (`http://localhost:8000/api/v1`):**

```bash
npm run server
```

**Terminal 2 — Start the Frontend Vite Dev Server (`http://localhost:5173`):**

```bash
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** in your browser.

### Additional Scripts

| Script                         | Command                | Description                                                                                    |
| ------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------- |
| `npm run server`               | `node server/index.js` | Starts the Express backend on `PORT` (default `8000`)                                          |
| `npm run start`                | `node server/index.js` | Production start script for the backend                                                        |
| `node server/seed-gu-docs.mjs` | —                      | Seeds the RAG database exclusively with official Galgotias University, Greater Noida documents |
| `npm run dev`                  | `vite`                 | Starts the Vite frontend development server                                                    |
| `npm run build`                | `vite build`           | Builds the production frontend bundle into `dist/`                                             |
| `npm run preview`              | `vite preview`         | Previews the built `dist/` frontend locally                                                    |
| `npx tsc --noEmit`             | —                      | Runs strict TypeScript type checking                                                           |

---

## 8. Demo Accounts & Authentication Flow

When `server/data/database.json` does not exist yet, the backend automatically seeds two accounts and the 9 official **Galgotias University, Greater Noida** documents from `server/gu-docs/`:

| Role        | Email                | Password      | Capabilities                                                                 |
| ----------- | -------------------- | ------------- | ---------------------------------------------------------------------------- |
| **Student** | `student@acadiq.edu` | `password123` | Chat, filters, citations, document viewer/download, feedback, settings       |
| **Admin**   | `admin@acadiq.edu`   | `password123` | All Student features + Document Upload/Re-index/Delete & Analytics Dashboard |

On the **Login** page, you can either enter credentials manually, use the **Fill Student Demo** / **Fill Admin Demo** quick-fill buttons, register a new account via **Sign Up**, or reset a password via **Forgot password?**.

---

## 9. Role-Based Access Control (RBAC)

- **Route Guards:** `ProtectedRoute` enforces authentication and role checks (`requiredRole="admin"` on `/admin/documents`, `/documents`, `/admin/analytics`, and `/analytics`).
- **Backend RBAC:** Every `/api/v1/*` route (except `/health` and `/auth/login|signup|reset-password`) requires a valid JWT Bearer token. Admin document management (`GET/POST/DELETE /documents*`) and `GET /analytics` require `role === "admin"`.
- **Isolated Sessions & Themes:** Student and Admin sessions store independent user profiles, JWT tokens, and theme preferences (`light` / `dark` / `system`). Switching roles uses the saved token if you have already signed into both roles, or redirects to `/login?role=<target>` to authenticate.

---

## 10. RAG Indexing & Retrieval Pipeline

1. **Upload & Extraction (`POST /api/v1/documents/upload`):**
   - Accepts `.pdf`, `.docx`, and `.txt` files via `multer` (max 50 MB).
   - Extracts text and page boundaries (`PDFParse.getText()` for PDFs, `mammoth.extractRawText()` for DOCX, UTF-8 read for TXT).
   - Saves document metadata, `pageCount`, and `pages[]` into `database.json` with status `"indexed"`.
2. **Chunking & Scoring (`searchDocuments`):**
   - Filters indexed documents by optional `category`, `department` (`"All Departments"` matches universally), and `semester`.
   - Splits each page into overlapping 750-character chunks (150-character overlap), strips stopwords, scores token overlap + partial matches + exact phrase boost, and deduplicates top results.
3. **Answer & Citation Generation (`POST /api/v1/chats/:chatId/query`):**
   - Synthesizes a formatted Markdown response highlighting the top matching sentences and supporting sources.
   - Attaches up to 3 `Citation` objects (`documentId`, `documentName`, `pageNumber`, `relevanceScore`, `snippet`, `matchedText`) and assigns `high` (`>= 65`), `medium` (`>= 35`), or `low` confidence.

- Fee-intent queries (e.g., MBA/MCA fees) use additional retrieval boosts for tuition-bearing evidence (`₹`, `tuition fee`, `per annum`) and prefer fee/admission documents over overview-only passages.
- Program-wise fee answers are formatted as structured bullets; if a program fee is not explicitly present in indexed text, the assistant now states that clearly instead of showing unrelated values.

4. **Official Galgotias University, Greater Noida Knowledge Base (`server/gu-docs/`):**
   - Run `node server/seed-gu-docs.mjs` (after starting the backend at least once so `server/data/database.json` exists) to replace any sample documents with the 9 official Galgotias University, Greater Noida knowledge documents:
     - `Galgotias_University_Official_Overview.txt` (Overview, leadership, NAAC A+ 3.37 CGPA, NIRF/THE/QS rankings, 25 schools & departments, official portals)
     - `Galgotias_Official_Latest_Updates_2027.txt` (2026–2027 admissions, GEEE / CUET / JEE / CLAT / CAT pathways & session updates)
     - `Galgotias_Programs_Fees_Admission_Guide.txt` (B.Tech, BCA, BBA, MBA tuition fees, eligibility, hostel & Sodexo mess fees, scholarship waivers)
     - `Galgotias_Postgrad_Law_Pharmacy_Fees.txt` (MCA, M.Tech, B.A. LL.B. (Hons.), B.Pharm tuition fees, exam fees & eligibility)
     - `Galgotias_Academic_Rules_Examination_Grading.txt` (75% attendance rule, IA/MTE/SEE passing criteria, 10-point relative grading, SGPA/CGPA, academic calendar)
     - `Galgotias_Placements_Campus_Life.txt` (Placement stats, top recruiters, MoUs, clubs, sports, campus life)
     - `Galgotias_Library_Transport_Hostel_AntiRagging.txt` (Library timings & borrowing limits, transport bus fees, hostel conduct, UGC zero-tolerance anti-ragging policy)
     - `Galgotias_PhD_Research_Fellowships.txt` (Ph.D. eligibility, NET/GATE exemptions, fellowship stipends, Scopus/SCI/WoS publications, plagiarism limit)
     - `Galgotias_Refund_Loan_Grievance_Medical.txt` (UGC fee refund policy, education loan tie-ups, SGRC/Ombudsman, ICC, 24x7 HCL Healthcare medical services)

---

## 11. Complete REST API Reference

Base URL: `http://localhost:8000/api/v1`

### Health & Authentication

| Method  | Endpoint               | Auth   | Description                                                              |
| ------- | ---------------------- | ------ | ------------------------------------------------------------------------ |
| `GET`   | `/health`              | Public | API health check                                                         |
| `POST`  | `/auth/signup`         | Public | Register a new `student` or `admin` account                              |
| `POST`  | `/auth/login`          | Public | Sign in and receive `{ user, token }`                                    |
| `POST`  | `/auth/reset-password` | Public | Reset account password by email                                          |
| `GET`   | `/auth/me`             | Bearer | Validate token and fetch current user                                    |
| `PATCH` | `/auth/profile`        | Bearer | Update `name`, `email`, `department`, `semester`, `notificationsEnabled` |

### Chats & Queries

| Method   | Endpoint               | Auth   | Description                                                        |
| -------- | ---------------------- | ------ | ------------------------------------------------------------------ |
| `GET`    | `/suggestions`         | Bearer | Dynamic suggested questions generated from indexed documents       |
| `GET`    | `/chats`               | Bearer | List current user's chat summaries                                 |
| `POST`   | `/chats`               | Bearer | Create a new chat                                                  |
| `DELETE` | `/chats`               | Bearer | Delete all chats & messages for current user                       |
| `GET`    | `/chats/:chatId`       | Bearer | Get full chat with sorted messages & citations                     |
| `PATCH`  | `/chats/:chatId`       | Bearer | Rename chat title                                                  |
| `DELETE` | `/chats/:chatId`       | Bearer | Delete a specific chat (`204 No Content`)                          |
| `POST`   | `/chats/:chatId/query` | Bearer | Send query (`{ query, filters, regenerate }`) and get cited answer |
| `POST`   | `/feedback`            | Bearer | Submit `up` or `down` rating for an assistant message              |

### Documents & Analytics

| Method   | Endpoint                  | Auth   | Description                                                                   |
| -------- | ------------------------- | ------ | ----------------------------------------------------------------------------- |
| `GET`    | `/documents/:id/content`  | Bearer | Fetch extracted text & pages (indexed docs for students, all for admins)      |
| `GET`    | `/documents/:id/download` | Bearer | Download original uploaded file                                               |
| `GET`    | `/documents`              | Admin  | Paginated, filtered, sortable document list                                   |
| `POST`   | `/documents/upload`       | Admin  | Multipart upload (`file`, `category`, `department`, `semester?`)              |
| `POST`   | `/documents/:id/reindex`  | Admin  | Re-extract and re-index a document                                            |
| `DELETE` | `/documents/:id`          | Admin  | Delete document from disk and database (`204 No Content`)                     |
| `GET`    | `/analytics`              | Admin  | KPIs, time series, categories, feedback split, top & low-confidence questions |

---

## 12. Design System

AcadIQ uses a high-contrast ChatGPT-inspired monochromatic palette defined via CSS custom properties in `src/index.css`:

| Token / Element                        | Light Mode             | Dark Mode             |
| -------------------------------------- | ---------------------- | --------------------- |
| **App Canvas (`--bg-app`)**            | `#ffffff`              | `#212121`             |
| **Sidebar / Surface (`--bg-surface`)** | `#f9f9f9`              | `#171717`             |
| **User Message Bubble**                | `#f4f4f4`              | `#2f2f2f`             |
| **Primary Action Button**              | `#0d0d0d` (white text) | `#ffffff` (dark text) |
| **Borders (`--border-color`)**         | `#e5e5e5`              | `#303030`             |
| **Primary Text (`--text-primary`)**    | `#0d0d0d`              | `#ececec`             |

---

## 13. Project Structure

```text
5th-Sem-Project/
├── server/
│   ├── index.js                     # Express 5 API, JWT auth, RBAC, Multer, RAG & analytics
│   ├── seed-gu-docs.mjs             # Seeds official Galgotias University, Greater Noida docs into DB
│   ├── gu-docs/                     # Official Galgotias University, Greater Noida knowledge base (.txt)
│   ├── test-document.txt            # Default sample academic regulation seeded on first boot
│   ├── data/                        # Runtime JSON database (gitignored)
│   └── uploads/                     # Runtime uploaded files (gitignored)
├── src/
│   ├── components/
│   │   ├── common/
│   │   │   ├── DocumentViewerDialog.tsx  # Full extracted document viewer & download modal
│   │   │   ├── ErrorBoundary.tsx
│   │   │   ├── ThemeProvider.tsx
│   │   │   └── Toast.tsx
│   │   └── ui/                      # Badge, Button, Dialog, Input, Select, Skeleton, Tooltip
│   ├── features/
│   │   ├── auth/ProtectedRoute.tsx  # Auth & Admin RBAC route guards
│   │   ├── chat/                    # ChatSidebar, CitationChip, InputBar, MessageBubble, SourcePanel, SuggestedQuestions
│   │   └── documents/DropZone.tsx   # Multi-file drag & drop uploader with progress & metadata
│   ├── layouts/                     # AppLayout.tsx, AuthLayout.tsx
│   ├── lib/                         # constants.ts, utils.ts
│   ├── mocks/data.ts                # Mock mode dataset & fallback generator
│   ├── pages/                       # LandingPage, LoginPage, SignupPage, ChatPage, DocumentsPage, AnalyticsPage, SettingsPage, NotFoundPage
│   ├── services/api.ts              # Unified HTTP + Mock API client
│   ├── store/index.ts               # Zustand Auth, Role Session, Theme & Chat stores
│   ├── types/index.ts               # Shared TypeScript interfaces
│   ├── App.tsx                      # Router & providers
│   ├── index.css                    # Tailwind v4 & CSS theme tokens
│   └── main.tsx                     # App entry point
├── public/                          # Static assets & icons
├── .env.example                     # Environment configuration template
├── package.json
├── tsconfig.json
├── vite.config.ts
├── AcadIQ_Project_Presentation.pptx # 16:9 project presentation deck
├── COMPLETE_ACADEMIC_COMPENDIUM.md  # Academic report & viva reference
├── PROJECT_MASTER_DETAILS_FOR_PPT.md
└── README.md
```

---

## 14. Mock Mode vs. Real Backend Mode

You can run AcadIQ either connected to the Express backend or standalone in mock mode:

- **Full-Stack Mode (Default in `.env`):** `VITE_USE_MOCK=false` — all requests go to `VITE_API_BASE_URL` (`http://localhost:8000/api/v1`) with real JWT tokens, file uploads, and persistent storage.
- **Frontend-Only Mock Mode:** Set `VITE_USE_MOCK=true` in `.env` and restart `npm run dev` to explore the UI without running `npm run server`.

---

## 15. Academic & Presentation Documentation

- **Presentation Deck:** [`AcadIQ_Project_Presentation.pptx`](./AcadIQ_Project_Presentation.pptx)
- **Academic Compendium:** [`COMPLETE_ACADEMIC_COMPENDIUM.md`](./COMPLETE_ACADEMIC_COMPENDIUM.md)
- **PPT Master Reference:** [`PROJECT_MASTER_DETAILS_FOR_PPT.md`](./PROJECT_MASTER_DETAILS_FOR_PPT.md)

---

## 16. Troubleshooting

- **`401 Unauthorized` or login fails on startup:** Ensure `npm run server` is running on port `8000` and `.env` has `VITE_USE_MOCK=false` and `VITE_API_BASE_URL=http://localhost:8000/api/v1`.
- **`Failed to fetch` on Login/Signup (most common in production):**
  - Verify backend is reachable: `GET https://acadiq-galgotias.onrender.com/api/v1/health` should return `200`.
  - Ensure frontend env uses `VITE_USE_MOCK=false` and `VITE_API_BASE_URL=https://acadiq-galgotias.onrender.com/api/v1`.
  - If your frontend runs on HTTPS, do not use an `http://` API URL.
  - Rebuild/redeploy frontend after changing env vars.
- **Fee answers look generic or mention wrong section:**
  - Ensure `Galgotias_Programs_Fees_Admission_Guide.txt` is indexed (Admin → Documents).
  - Clear restrictive filters in chat input (Category/Department/Semester) and ask again.
  - If a specific program fee is absent in source text, the assistant will explicitly mark it as unavailable instead of guessing.
- **`Email already registered` during Sign Up:** Account already exists. Use **Sign In** or **Forgot password** instead of creating the same account again.
- **`This account is registered as student/admin` at login:** Select the same role used at signup.
- **Documents page shows "Admin Access Required":** Sign in with an admin account (`admin@acadiq.edu` / `password123`) or use **Switch to Admin Portal** in the sidebar/settings.
- **No citations found when asking a question:** Check if your uploaded document is in `indexed` status under **Documents**, or clear active Category / Department / Semester filters in the chat input bar.
- **Port `8000` or `5173` already in use:** Change `PORT` in `.env` (and update `VITE_API_BASE_URL` accordingly), then restart both servers.

---

## 17. Deployment (Render / Vercel)

### Option A — One-Click Full-Stack Deploy on Render (Recommended)

`server/index.js` automatically serves the built Vite frontend (`dist/`) and seeds the 9 official Galgotias University, Greater Noida documents on first boot.

1. Push your repo to GitHub (`render.yaml` is included).
2. On [Render](https://render.com), click **New + → Blueprint** (or **Web Service**) and connect `Shivansh1146/5th-Sem-Project`.
3. Render reads `render.yaml` (`npm install --include=dev && npm run build`, start `npm start`) and auto-generates `JWT_SECRET`.
4. Add `MONGODB_URI` (your MongoDB Atlas `mongodb+srv://...` URI) and `MONGODB_DB=acadiq` in Render's **Environment** tab for permanent cloud persistence across free-tier restarts/sleeps.

### Option B — Split Deploy (Vercel Frontend + Render Backend)

- **Backend:** Deploy on Render using `npm install` / `npm start` with `JWT_SECRET` set.
- **Frontend:** Deploy on Vercel (`vercel.json` is included for SPA routing) with `VITE_USE_MOCK=false` and `VITE_API_BASE_URL=https://acadiq-galgotias.onrender.com/api/v1`.

### Deployed URL Notes

- Verified working full-stack URL: **https://acadiq-galgotias.onrender.com**
- If you use another frontend domain, point it to the same backend URL above and redeploy after env updates.

---

## 18. License

Created for the 5th Semester University Capstone Project. Distributed under the **MIT License**.

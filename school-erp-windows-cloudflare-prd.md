# Product Requirements Document (PRD): Hybrid Windows Local-Server School ERP (Supabase + Dynamic Cloudflare Tunnel)

> **Instructions for Claude Code (`CLAUDE.md` / Vibe Coding Spec):** Read this entire specification before generating any code. Build iteratively following the phased roadmap. The app runs on a **Windows PC/Server via Docker Desktop + WSL2** using **Self-Hosted Supabase**, works 100% offline over school LAN/Wi-Fi, and lets the Super Admin toggle internet access ON/OFF and switch between a **Cloudflare Quick Tunnel (free temporary `*.trycloudflare.com` URL)** and a **Named Custom Domain** directly from the Admin UI.

---

## 1. Project Overview & Hybrid Windows Architecture
Build an **All-in-One School ERP, Public Website, and WhatsApp-First Parent Portal** designed for K–12 schools.

### How the Hybrid Local + Dynamic Cloudflare Mode Works
1. **Windows Local Server (Always Available on LAN):**
   - Runs on Windows 10/11 or Windows Server using **Docker Desktop (WSL2 backend)**.
   - Accessible on school Wi-Fi/LAN at `http://localhost:3000` and `http://<WINDOWS-LAN-IP>:3000` (e.g., `http://192.168.1.50:3000`) at 100% speed even with zero internet connection.
2. **Two-Mode Cloudflare Tunnel (Managed from Admin UI):**
   - **Mode 1: Free Temporary Domain (`QUICK_TUNNEL` — Zero Domain Needed):**
     - Runs `cloudflared tunnel --url http://nextjs:3000` inside Docker.
     - Cloudflare automatically assigns a live temporary HTTPS URL (e.g., `https://random-words-here.trycloudflare.com`).
     - A lightweight tunnel-controller sidecar reads the generated `*.trycloudflare.com` URL from `cloudflared` logs and saves it to `system_settings.active_public_url` so the Admin UI displays a **one-click Copy & QR Code share button** for testing on mobile phones!
   - **Mode 2: Production Custom Domain (`NAMED_TUNNEL` — UI Switchable Later):**
     - When the school buys a domain later (e.g., `portal.yourschool.edu.in`), the Super Admin switches the dropdown in **System Settings -> Internet Gateway** from `Quick Temporary Tunnel` to `Custom Domain Tunnel`, pastes the `CLOUDFLARE_TUNNEL_TOKEN` + custom domain, and clicks **Apply & Restart Tunnel**—zero code changes required.
3. **Manual On/Off Master Switch (`online_access_enabled`):**
   - Even when the internet is connected, external access only works when `online_access_enabled = true`.
   - When `false`, Next.js middleware blocks external Cloudflare requests with a clean *"School Portal is in Local-Only Mode"* screen while allowing all local LAN IPs (`192.168.x.x`, `10.x.x.x`, `127.0.0.1`).

---

## 2. Tech Stack
- **Host OS & Runtime:** Windows 10/11 (Docker Desktop with WSL2)
- **Frontend & Backend:** Next.js 15 (App Router) + React + TypeScript + Tailwind CSS + Shadcn/UI + Lucide Icons
- **Database, Auth & Storage:** **Self-Hosted Supabase** (Docker Compose: PostgreSQL 15, GoTrue Auth, PostgREST, Realtime, Kong API Gateway, Supabase Storage)
- **Tunnel & Gateway Controller:** `cloudflare/cloudflared:latest` + internal Node.js tunnel-supervisor endpoint (manages Quick vs. Named tunnel mode & captures `*.trycloudflare.com` URL)
- **Background Job Queue:** `pg-boss` (PostgreSQL-backed queue inside Supabase—no Redis needed) for queued WhatsApp messages, emails, and backups
- **Payments:** Razorpay Checkout + Webhook Handler (active when Online Mode is ON)
- **Messaging:** Meta WhatsApp Business Cloud API + Nodemailer/Resend
- **PDF Generation:** `@react-pdf/renderer` (100% offline local rendering for Receipts, Report Cards, Admit Cards, TC, ID Cards)

---

## 3. User Roles & Row-Level Security (RLS)
Enforce permissions in both Next.js Middleware AND PostgreSQL Row-Level Security (RLS):

1. **Super Admin / Principal:** Full system access, **Internet Access Master Toggle**, **Cloudflare Domain Mode Switcher (Quick Temp URL vs. Custom Domain)**, local/cloud backup manager, financial reports, fee structures, staff permissions, CMS control.
2. **Accountant / Office Clerk:** Counter Cash/UPI fee collection, invoice generation, expense tracking, admission processing, certificate/ID printing.
3. **Teacher:** Mobile-first daily attendance, homework/notes upload, exam marks entry, timetable view, student remarks, leave requests.
4. **Parent / Guardian:** View linked children, pay fees online (when internet mode is ON), download receipts/report cards, view attendance & homework, book PTM slots.
5. **Student:** View timetable, download study materials, take offline-capable MCQ practice quizzes, view digital ID card and results.
6. **Public Visitor (Unauthenticated):** Browse public school website, view notices/events/gallery, submit online admission inquiries.

---

## 4. Database Schema (Supabase PostgreSQL + RLS)
Create SQL migrations inside `supabase/migrations/` with proper foreign keys, indexes, and RLS policies:

- `system_settings`:
  - `id` (UUID, singleton row)
  - `school_name` (TEXT)
  - `school_logo_path` (TEXT)
  - `online_access_enabled` (BOOLEAN, default `false`)
  - `tunnel_mode` (ENUM: `'QUICK_TUNNEL'`, `'NAMED_TUNNEL'`, default `'QUICK_TUNNEL'`)
  - `custom_domain` (TEXT, nullable)
  - `cloudflare_tunnel_token` (TEXT, nullable, encrypted/masked in UI)
  - `active_public_url` (TEXT, nullable — auto-populated with `https://xxx.trycloudflare.com` in Quick mode or `https://<custom_domain>` in Named mode)
  - `tunnel_status` (ENUM: `'ONLINE'`, `'OFFLINE'`, `'PAUSED_BY_ADMIN'`, `'STARTING'`)
  - `last_cloud_backup_at` (TIMESTAMPTZ)
  - `updated_by` (UUID)
  - `updated_at` (TIMESTAMPTZ)
- `profiles`: `id` (references `auth.users`), `full_name`, `phone`, `role` (`super_admin` | `accountant` | `teacher` | `parent` | `student`), `avatar_path`, `is_active`, `created_at`
- `academic_years`: `id`, `name` (e.g., `"2026-2027"`), `start_date`, `end_date`, `is_current`
- `classes` & `sections`: `id`, `name` (Class 1–12), `section_name` (A, B, C), `class_teacher_id`, `capacity`
- `subjects`: `id`, `name`, `code`, `class_id`, `teacher_id`, `type` (`Theory` | `Practical`)
- `students`: `id`, `profile_id`, `admission_no`, `roll_no`, `class_id`, `section_id`, `dob`, `gender`, `blood_group`, `address`, `photo_path`, `status` (`Active` | `Alumni` | `TC_Issued`)
- `student_parents`: `parent_profile_id`, `student_id`, `relationship`, `is_primary_contact`
- `admissions`: `id`, `applicant_name`, `applying_class_id`, `parent_name`, `phone`, `email`, `documents_json`, `status` (`Inquiry` | `Applied` | `Test_Scheduled` | `Approved` | `Rejected`)
- `attendance`: `id`, `student_id`, `class_id`, `date`, `status` (`Present` | `Absent` | `Late` | `Excused`), `marked_by`, `notification_status` (`Pending` | `Sent` | `Skipped`)
- `fee_structures`: `id`, `academic_year_id`, `class_id`, `fee_head`, `amount`, `frequency` (`Monthly` | `Quarterly` | `Annual`), `due_day`
- `fee_invoices`: `id`, `student_id`, `fee_structure_id`, `month_year`, `amount_due`, `late_fee`, `discount`, `status` (`Paid` | `Partial` | `Unpaid` | `Overdue`)
- `transactions`: `id`, `invoice_id`, `amount_paid`, `payment_mode` (`Cash` | `UPI_Counter` | `Razorpay` | `BankTransfer`), `gateway_txn_id`, `receipt_no`, `collected_by`, `paid_at`
- `timetables`: `id`, `class_id`, `section_id`, `day_of_week`, `period_no`, `start_time`, `end_time`, `subject_id`, `teacher_id`, `room_no`
- `exams` & `exam_marks`: `exam_id`, `name`, `term`, `student_id`, `subject_id`, `marks_obtained`, `max_marks`, `grade`, `teacher_remarks`
- `homework`: `id`, `class_id`, `section_id`, `subject_id`, `teacher_id`, `title`, `description`, `attachment_path`, `due_date`
- `cms_content`: `id`, `type` (`Notice` | `Event` | `Gallery` | `Banner`), `title`, `slug`, `body`, `media_paths`, `is_public`, `published_at`
- `certificates`: `id`, `student_id`, `type` (`TC` | `Bonafide` | `Character` | `AdmitCard`), `serial_no`, `issued_date`, `file_path`
- `outbound_queue`: `id`, `channel` (`WhatsApp` | `Email` | `Backup`), `recipient`, `payload_json`, `status` (`Queued` | `Sent` | `Failed`), `retry_count`, `created_at`

---

## 5. Detailed Functional Modules

### Module A: Admin Internet Gateway & Dynamic Cloudflare Switcher (Priority)
Build a dedicated **System Settings -> Internet & Domain Gateway** control panel for `super_admin`:
- **Live Status Header Bar:** Shows `🟢 Online` (with clickable/copyable active URL), `🟡 No Internet`, or `🔴 Local-Only (Admin Paused)`.
- **Master Internet On/Off Toggle:**
  - Toggling **ON** starts the `cloudflared` tunnel process and sets `online_access_enabled = true`.
  - Toggling **OFF** stops/pauses external traffic (`online_access_enabled = false`) and immediately rejects external Cloudflare headers (`cf-connecting-ip`) while keeping local LAN (`localhost` / `192.168.x.x`) 100% open.
- **Domain Mode Switcher (UI-Configurable):**
  - **Option 1: Temporary Cloudflare URL (`QUICK_TUNNEL` — Default for Testing):**
    - No Cloudflare account or domain required.
    - Runs `cloudflared tunnel --no-autoupdate --url http://nextjs:3000`.
    - Automatically parses the `https://*.trycloudflare.com` URL from stdout/stderr, saves it to `system_settings.active_public_url`, and displays a **Copy Link** button + **QR Code** so admins/testers can scan and test from mobile data right away.
  - **Option 2: Custom School Domain (`NAMED_TUNNEL` — Production):**
    - UI form fields for **Custom Domain** (e.g., `portal.myschool.in`) and **Cloudflare Tunnel Token**.
    - Clicking **Save & Switch Mode** updates `system_settings` and restarts the tunnel runner with `cloudflared tunnel --no-autoupdate run --token <TOKEN>`.
- **Single-Origin Proxy Routing (Important for Quick Tunnel):**
  - Since a free `*.trycloudflare.com` Quick Tunnel exposes **one port (`3000`)**, configure Next.js rewrites (`next.config.ts`) so `/supabase/*` proxies internally to `http://supabase-kong:8000/*`. That way, Supabase Auth and Storage work seamlessly over the single temporary `*.trycloudflare.com` URL without needing a second tunnel!

### Module B: Public School Website & Online Admissions (CMS)
- Public landing page, notice ticker, events gallery, and Principal's message hosted directly from the local Windows server.
- Multi-step online admission form storing applicant documents in local Supabase Storage (`admissions` bucket).
- When `online_access_enabled = false`, external visitors see a clean *"School Portal is Offline — Visit School Office or Check Back During School Hours"* screen.

### Module C: Student Directory & Offline PDF Documents
- Bulk CSV/Excel student import with validation.
- **100% Offline PDF Engine (`@react-pdf/renderer`):** Instant generation of **Student ID Cards (with QR code)**, **Bonafide Certificates**, **Transfer Certificates (TC)**, and **Exam Admit Cards** using bundled local fonts/assets.

### Module D: Mobile-First Attendance + Queued WhatsApp Alerts
- Teachers connect to Windows LAN IP (`http://192.168.x.x:3000`) or active tunnel URL to mark attendance (`Present` default, single tap for `Absent`/`Late`).
- Absent records enqueue a job in `outbound_queue` and send via Meta WhatsApp Cloud API whenever internet + `online_access_enabled` are both active.

### Module E: Hybrid Fee Management (Counter + Razorpay)
- **Counter Mode (Always Works Offline):** Clerk collects Cash/QR UPI at the school desk and prints an instant serialized PDF receipt.
- **Online Parent Payment (When Internet Toggle is ON):** Parents pay via Razorpay Checkout using the active public URL; webhook updates `fee_invoices` and generates the receipt.

### Module F: Clash-Free Timetable, Exams & Report Cards
- Visual timetable builder preventing teacher or room double-booking.
- Marks entry with auto-calculation of totals, percentages, grades, and class rank, exporting branded PDF report cards locally.

---

## 6. Windows Server Setup & Local-First Rules
1. **Windows Compatibility (`docker-compose.yml`):**
   - Use Linux containers on Docker Desktop (WSL2).
   - Store PostgreSQL data and Supabase Storage files in named Docker volumes mapped cleanly so Windows path/permission issues never corrupt database files.
   - Include a `start-school-server.bat` helper script in the project root so school staff can start/check the server with a double-click on Windows.
2. **Zero External Runtime Dependencies:** Bundle all fonts (`public/fonts/`), icons (`lucide-react`), and logos locally. Never load Google Fonts or external CDN scripts that fail when offline.
3. **Relative Storage Paths:** Store relative paths in PostgreSQL (`students/photo_123.jpg`) and serve files via Next.js `/supabase/storage/v1/...` proxy so images/PDFs load identically on `localhost`, `192.168.x.x`, `*.trycloudflare.com`, and future custom domains.

---

## 7. Phased Build Roadmap for Claude Code
1. **Phase 1: Windows Docker Compose (Next.js + Self-Hosted Supabase + Dynamic Cloudflared Supervisor) & Admin Gateway UI** — Set up `docker-compose.yml`, `/supabase/*` Next.js proxy rewrite, SQL migrations with RLS, RBAC Auth, and the **Super Admin Internet On/Off + Quick/Custom Domain Switcher UI** (with QR code display for the `*.trycloudflare.com` URL).
2. **Phase 2: Public Website & Admissions** — Build the local-asset public website, CMS notice/event manager, and admission inquiry workflow.
3. **Phase 3: Academics, Timetable & LAN Attendance** — Implement Classes, Sections, Students (CSV import), Clash-Free Timetable, and Mobile Attendance sheet.
4. **Phase 4: Offline PDF Engine & Fee Counter** — Build Fee Structures, Counter Cash/UPI receipts, and offline `@react-pdf/renderer` templates (Receipts, ID Cards, TC, Bonafide).
5. **Phase 5: Outbound Queue, Razorpay & WhatsApp Integration** — Implement `pg-boss` background worker, Meta WhatsApp alerts, Razorpay online payment + webhooks, and Windows local/cloud backup scripts.

---

## 8. Environment Variables (`.env.local`)
```env
# Self-Hosted Supabase (Proxied via Next.js /supabase for single-URL tunnel compatibility)
NEXT_PUBLIC_SUPABASE_URL="/supabase"
INTERNAL_SUPABASE_URL="http://supabase-kong:8000"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-local-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-local-service-role-key"
DATABASE_URL="postgresql://postgres:your-super-secret-password@supabase-db:5432/postgres"

# Windows LAN & Tunnel Defaults
SCHOOL_LAN_SUBNETS="127.0.0.1,::1,192.168.,10.,172."
DEFAULT_TUNNEL_MODE="QUICK_TUNNEL"
CLOUDFLARE_TUNNEL_TOKEN=""

# Optional Cloud Integrations (Active only when Online + Admin Toggle ON)
NEXT_PUBLIC_RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""
RAZORPAY_WEBHOOK_SECRET=""

WHATSAPP_PHONE_NUMBER_ID=""
WHATSAPP_ACCESS_TOKEN=""
WHATSAPP_VERIFY_TOKEN=""
```

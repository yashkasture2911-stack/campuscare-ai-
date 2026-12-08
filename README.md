# CampusCare AI — NMIET Talegaon Smart Campus Reporting & Resolution Platform

CampusCare AI is a responsive, AI-assisted campus problem reporting, tracking, and resolution platform tailored for **Nutan College of Engineering (NMIET), Talegaon Dabhade**. It enables **Students**, **Teachers / Faculty**, and **Non-teaching Staff** to report campus issues, academic feedback, maintenance problems, and sensitive welfare concerns without displaying personal identifiers in public views.

## Key Capabilities

1. **Role-Based Anonymous Intake**: Supports Student, Teacher / Faculty, and Non-teaching Staff roles with optional academic context (omitted automatically on sensitive reports).
2. **7 Campus Domains & 36 Sub-Categories**: Covers Infrastructure, Water & Hygiene, Academic Issues, Teacher & Faculty Feedback, Student Welfare, Staff Concerns, Canteen, Transport, Campus Wi-Fi, Administration, and Safety.
3. **Server-Side Gemini AI Triage (`gemini-4-hydrogen`)**:
   - Automatic categorization & department routing suggestions
   - Neutral 1–2 sentence summarization
   - Operational priority suggestion with justification
   - Open-report duplicate detection
   - Abusive language flagging for human moderation
   - Weekly campus problem summary & recurring cluster synthesis
   - Strict guardrail: AI never adjudicates allegations against teachers or students; sensitive cases route to human committees.
4. **Zero-Identity Tracking & Anonymous Follow-Up**: Generates a unique Tracking ID (`CC-YYYY-XXXXXX`) and private 6-digit PIN (hashed with SHA-256) so reporters can check status across 6 stages (`Submitted` → `Under Review` → `Assigned` → `In Progress` → `Resolved` → `Closed`) and send anonymous follow-up messages.
5. **Isolated Sensitive Review & RBAC**: Confidential concerns are written to a separate `sensitive_reports` Firestore collection protected by `firestore.rules` so only explicitly authorized administrators can inspect them.
6. **Analytics & Anonymized CSV Export**: Interactive Recharts dashboards (category, department, weekly trends, pipeline status) plus one-click anonymized CSV export.

## Local Installation & Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Set `GEMINI_API_KEY` in your environment / Secrets panel (never expose in `VITE_*` client variables).
   `src/firebase.ts` is connected to Firebase project `campuscare-ai-79679`.
3. **Enable Firebase Authentication & Deploy Firestore Rules (`campuscare-ai-79679`)**:
   - In **Firebase Console → `campuscare-ai-79679` → Authentication → Sign-in method**, enable **Email/Password** and **Google**.
   - In **Authentication → Settings → Authorized domains**, add `localhost` and your preview/production hostname.
   - Deploy `firestore.rules` to `campuscare-ai-79679` (`firebase deploy --only firestore:rules` or paste into Firestore Rules editor) so authenticated users can read/write `/users/{uid}`, `/users/{uid}/my_submissions`, `/reports`, and `/tracking_receipts`.
4. **Run development server (Express + Vite on port 3000)**:
   ```bash
   npm run dev
   ```
5. **Build & run production**:
   ```bash
   npm run build
   npm run start
   ```

## Deployment (Vercel / Cloud Run)

1. Push repository to GitHub and import into Vercel (or deploy via Cloud Run).
2. Configure environment variable `GEMINI_API_KEY` in Vercel Project Settings → Environment Variables.
3. Ensure `firestore.rules` is deployed to `campuscare-ai-79679` (`firebase deploy --only firestore:rules`) and add your production domain to **Firebase Console → Authentication → Settings → Authorized Domains**.

## Test Plan

| Test ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| TC-01 | Anonymous Standard Report Submission | Open **Report Issue**, select Student → Infrastructure → Projector problems, fill title, description, building, click **Submit Anonymously**. | Gemini AI triage runs on `/api/ai/analyze-report`; report persists in `reports` + `tracking_receipts`; unique `CC-YYYY-XXXXXX` ID & 6-digit PIN displayed; zero PII stored. |
| TC-02 | Sensitive Report Isolation | Select **Sensitive Concern** or Student Welfare → Bullying concerns, submit report. Sign out or view **Dashboard**. | Stored strictly in `sensitive_reports`; never appears in User Dashboard; `getDocs(collection(db, 'sensitive_reports'))` fails for non-reviewers. |
| TC-03 | Zero-Identity Report Tracking & Follow-Up | Open **Track Report**, enter `CC-2026-1042` (demo) or newly created ID + 6-digit PIN, submit follow-up message. | 6-stage stepper renders status & assigned department; valid PIN posts message to `followups`; invalid PIN is rejected. |
| TC-04 | Admin RBAC & Resolution Workflow | Open **Admin**, sign in with authorized Google account, update a report status to `Resolved`, add resolution note, export CSV. | Status & resolution note persist to both `reports` and `tracking_receipts`; exported CSV contains zero PII. |
| TC-05 | Weekly AI Campus Summary | Open **Analytics**, click **Generate AI Weekly Briefing**. | Backend `/api/ai/weekly-summary` synthesizes executive summary, recurring clusters, and recommended actions via Gemini AI. |
| TC-06 | Responsive Mobile & Tablet Layout | Resize viewport to 375px mobile and 768px tablet. | Bottom thumb-zone nav bar appears on mobile (`<= 15%` viewport height), tables scroll horizontally, zero overflow or clipped buttons. |

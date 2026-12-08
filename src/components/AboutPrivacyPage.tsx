import { EyeOff, FileCheck2, Lock, Scale, ShieldCheck } from 'lucide-react';
import { AppPage } from '../types';

export function AboutPrivacyPage({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-8">
      <div>
        <p className="text-xs font-medium text-blue-700 mb-1.5">Honesty, Governance & Data Boundaries</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
          About CampusCare AI & Privacy Architecture
        </h1>
        <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed">
          Designed for Nutan College of Engineering (NMIET), Talegaon Dabhade. We are transparent about what data
          CampusCare AI collects, how Gemini AI assists triage, and who has access to submitted records.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-navy-50 text-navy-900 flex items-center justify-center">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-navy-900">What Information Is Collected</h2>
          <ul className="text-sm text-slate-600 space-y-2 leading-relaxed">
            <li>· Firebase Auth account (Email/Password or Google) plus College PRN / Staff ID stored strictly inside your private user profile (<span className="font-mono text-xs">/users/&#123;uid&#125;</span>) before accessing campus or completed data.</li>
            <li>· Role selection (Student, Teacher/Faculty, or Non-teaching Staff) and personal Tracking ID reference list so you can view your completed issues.</li>
            <li>· Report category, title, description, building/room, and optional photo attachment.</li>
            <li>· Optional academic context (department, year, division) — omitted automatically on sensitive reports.</li>
            <li>· A salted SHA-256 hash of your private 6-digit Follow-Up PIN (never stored in plain text).</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <EyeOff className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-navy-900">What Is Never Shown or Attached to Reports</h2>
          <ul className="text-sm text-slate-600 space-y-2 leading-relaxed">
            <li>· Your College PRN, name, phone number, UID, and email are never written into campus report documents or shown on public boards.</li>
            <li>· Other students, teachers, and general users only see the report text, building/room, and Tracking ID.</li>
            <li>· Only you can read your private <span className="font-mono text-xs">my_submissions</span> list, and only verified authorized administrators can access sensitive queues.</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-navy-900">Who Can Access Sensitive Reports</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Reports involving bullying, harassment, discrimination, or unfair treatment are written to a separate
            Firestore collection (<span className="font-mono text-xs">sensitive_reports</span>) enforced by database
            security rules. Students, general teachers, and unauthenticated users cannot read or list sensitive
            reports. Only explicitly authorized NMIET administrators and Internal Complaints Committee reviewers can
            access them.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <Scale className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-navy-900">Ethical AI Boundaries</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Gemini AI runs strictly on the backend server to categorize reports, summarize long descriptions, suggest
            priority, detect duplicates, flag abusive language for moderation, and identify recurring campus trends. AI
            never judges whether allegations against teachers or students are true; human committees handle all
            investigations.
          </p>
        </div>
      </div>

      <div className="bg-navy-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-blue-200 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold">Ready to report an issue or check a ticket?</h2>
            <p className="text-xs text-slate-200 mt-1">
              Start an anonymous submission or look up status using your Tracking ID.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('submit')}
            className="px-4 py-2.5 bg-white text-navy-900 text-xs font-semibold rounded-xl hover:bg-blue-50"
          >
            Submit Report
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className="px-4 py-2.5 border border-white/25 text-white text-xs font-semibold rounded-xl hover:bg-white/10"
          >
            Track ID
          </button>
        </div>
      </div>
    </div>
  );
}

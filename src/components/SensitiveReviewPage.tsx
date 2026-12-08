import { FormEvent, useState } from 'react';
import { ArrowLeft, Loader2, Lock, Scale, ShieldAlert } from 'lucide-react';
import {
  AppPage,
  NMIET_ASSIGNABLE_OFFICES,
  REPORT_STATUS_FLOW,
  ReportPriority,
  ReportStatus,
  SensitiveReport,
} from '../types';
import { adminUpdateSensitiveReport } from '../services/reportService';
import { PriorityText, StatusText } from './StatusBadge';

interface SensitiveReviewPageProps {
  sensitiveReports: SensitiveReport[];
  canViewSensitive: boolean;
  userEmail: string | null;
  onRefreshData: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function SensitiveReviewPage({
  sensitiveReports,
  canViewSensitive,
  userEmail,
  onRefreshData,
  onNavigate,
}: SensitiveReviewPageProps) {
  const [selected, setSelected] = useState<SensitiveReport | null>(null);
  const [status, setStatus] = useState<ReportStatus>('Under Review');
  const [priority, setPriority] = useState<ReportPriority>('High');
  const [dept, setDept] = useState<string>('Internal Complaints Committee (ICC)');
  const [reviewerEmail, setReviewerEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [reporterNote, setReporterNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!canViewSensitive) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-700 flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-navy-900">Restricted Access</h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Sensitive welfare, harassment, and conduct complaints are strictly isolated and accessible only to
            explicitly authorized impartial administrators.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="mt-6 px-5 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800"
          >
            Back to Admin Console
          </button>
        </div>
      </div>
    );
  }

  const openCase = (item: SensitiveReport) => {
    setSelected(item);
    setStatus(item.status);
    setPriority(item.priority);
    setDept(item.assignedDepartment || 'Internal Complaints Committee (ICC)');
    setReviewerEmail(item.assignedReviewerEmail || userEmail || '');
    setNotes(item.resolutionNotes || '');
    setReporterNote('');
    setErrorMsg('');
    setFeedback('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (selected.isDemo && selected.id.startsWith('demo-sensitive-')) {
      setErrorMsg('Seed sample data into Firestore first to persist confidential review updates.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await adminUpdateSensitiveReport({
        reportId: selected.id,
        trackingId: selected.trackingId,
        status,
        priority,
        assignedDepartment: dept,
        assignedReviewerEmail: reviewerEmail,
        resolutionNotes: notes,
        reporterSafeUpdate: reporterNote,
      });
      setFeedback(`Confidential case ${selected.trackingId} updated.`);
      setSelected(null);
      await onRefreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update confidential report.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-navy-900 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Admin Console</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
            Confidential & Sensitive Report Review
          </h1>
        </div>
        <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
          Authorized Reviewer: <strong className="text-navy-900">{userEmail}</strong>
        </div>
      </div>

      {/* Impartiality Notice */}
      <div className="bg-navy-900 text-white rounded-2xl p-5 flex items-start gap-3.5">
        <Scale className="w-5 h-5 text-blue-200 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm leading-relaxed">
          <p className="font-semibold">Human-Only Impartial Review Policy</p>
          <p className="text-slate-200 mt-1">
            AI triage only assists with routing and urgency tagging. Automated systems never determine whether
            allegations against teachers, staff, or students are true. All sensitive cases require confidential human
            verification under NMIET governance guidelines.
          </p>
        </div>
      </div>

      {feedback && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">{errorMsg}</div>
      )}

      {sensitiveReports.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-600">
          No confidential reports currently in queue.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {sensitiveReports.map((item) => (
            <article key={item.id} className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-navy-900">{item.trackingId}</span>
                    <span>·</span>
                    <span>{item.subCategory || item.category}</span>
                    {item.isDemo && (
                      <>
                        <span>·</span>
                        <span className="text-blue-700 font-semibold">Demo Data</span>
                      </>
                    )}
                  </div>
                  <StatusText status={item.status} />
                </div>

                <h2 className="text-base font-semibold text-navy-900">{item.title}</h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.description}</p>

                {item.aiModerationFlag && (
                  <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>Moderation Note: {item.aiModerationReason}</span>
                  </div>
                )}

                {item.resolutionNotes && (
                  <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <strong className="text-navy-900">Committee Note: </strong>
                    {item.resolutionNotes}
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <PriorityText priority={item.priority} />
                  <p className="text-slate-500">Committee: {item.assignedDepartment || 'Unassigned'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openCase(item)}
                  className="px-4 py-2 bg-navy-900 text-white text-xs font-semibold rounded-xl hover:bg-navy-800"
                >
                  Review Case
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Case Review Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <p className="text-xs font-mono text-blue-700 font-semibold">{selected.trackingId}</p>
                <h3 className="text-lg font-bold text-navy-900 mt-0.5">{selected.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs font-semibold text-slate-500 hover:text-navy-900"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ReportStatus)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {REPORT_STATUS_FLOW.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ReportPriority)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {(['Low', 'Medium', 'High', 'Critical'] as ReportPriority[]).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Assigned Committee / Office</label>
                <select
                  value={dept}
                  onChange={(e) => setDept(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {NMIET_ASSIGNABLE_OFFICES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Assigned Reviewer Email</label>
                <input
                  type="email"
                  value={reviewerEmail}
                  onChange={(e) => setReviewerEmail(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Sealed Internal Investigation Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Confidential committee notes (never exposed publicly)..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Safe Status Note for Reporter Tracking Receipt
                </label>
                <textarea
                  rows={2}
                  value={reporterNote}
                  onChange={(e) => setReporterNote(e.target.value)}
                  placeholder="Non-identifying update shown only when reporter looks up their Tracking ID..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-navy-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-navy-900 text-white rounded-xl text-xs font-semibold hover:bg-navy-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Confidential Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

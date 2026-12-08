import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import firestoreRulesText from '../../firestore.rules?raw';
import {
  CampusReport,
  FollowUpMessage,
  REPORT_STATUS_FLOW,
  TrackingReceipt,
} from '../types';
import {
  fetchFollowUpMessages,
  lookupTrackingReceipt,
  postFollowUpMessage,
} from '../services/reportService';
import { PriorityText, StatusText } from './StatusBadge';

interface TrackReportPageProps {
  initialTrackingId?: string;
  isAdmin: boolean;
}

const DEMO_SAMPLE_IDS = [
  { id: 'CC-2026-1042', label: 'Projector (In Progress)' },
  { id: 'CC-2026-1089', label: 'Water Cooler (Resolved)' },
  { id: 'CC-2026-1124', label: 'Campus Wi-Fi (Assigned)' },
  { id: 'CC-2026-2001', label: 'Confidential Welfare' },
];

export function TrackReportPage({ initialTrackingId = '', isAdmin }: TrackReportPageProps) {
  const [trackingInput, setTrackingInput] = useState(initialTrackingId);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [followUpPermissionError, setFollowUpPermissionError] = useState(false);
  const [rulesCopied, setRulesCopied] = useState(false);
  const [receipt, setReceipt] = useState<TrackingReceipt | null>(null);
  const [reportDetails, setReportDetails] = useState<CampusReport | null>(null);
  const [messages, setMessages] = useState<FollowUpMessage[]>([]);

  const [followUpPin, setFollowUpPin] = useState('');
  const [followUpText, setFollowUpText] = useState('');
  const [sendingFollowUp, setSendingFollowUp] = useState(false);
  const [followUpFeedback, setFollowUpFeedback] = useState('');

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setRulesCopied(true);
      setTimeout(() => setRulesCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const performLookup = async (idToLookup: string) => {
    const clean = idToLookup.trim().toUpperCase();
    if (!clean) return;
    setErrorMsg('');
    setFollowUpFeedback('');
    setFollowUpPermissionError(false);
    setLoading(true);
    try {
      const res = await lookupTrackingReceipt(clean);
      if (!res.receipt) {
        setReceipt(null);
        setReportDetails(null);
        setMessages([]);
        setErrorMsg(`No report found with Tracking ID "${clean}". Please double-check your receipt.`);
        return;
      }
      setReceipt(res.receipt);
      setReportDetails(res.reportDetails);
      try {
        const msgs = await fetchFollowUpMessages(clean, res.receipt.collectionType, isAdmin);
        setMessages(msgs);
      } catch (followErr) {
        const msg = followErr instanceof Error ? followErr.message : String(followErr);
        if (msg.includes('FIRESTORE_PERMISSION_DENIED_FOLLOWUPS') || msg.includes('Missing or insufficient permissions')) {
          setMessages([]);
          setFollowUpPermissionError(true);
        } else {
          setMessages([]);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to look up tracking ID.';
      if (msg.includes('Missing or insufficient permissions')) {
        setErrorMsg(
          'Firestore rules blocked tracking lookup. Republish the latest firestore.rules in Firebase Console (campuscare-ai-79679).'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialTrackingId) {
      setTrackingInput(initialTrackingId);
      void performLookup(initialTrackingId);
    }
  }, [initialTrackingId]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(trackingInput);
  };

  const handleSendFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!receipt) return;
    setFollowUpFeedback('');
    setErrorMsg('');
    setSendingFollowUp(true);
    try {
      await postFollowUpMessage({
        trackingId: receipt.trackingId,
        senderType: 'reporter',
        message: followUpText,
        pinOrSecret: followUpPin,
        expectedPinHash: receipt.followUpPinHash,
      });
      setFollowUpText('');
      setFollowUpFeedback('Anonymous follow-up delivered securely to the assigned office.');
      const refreshed = await fetchFollowUpMessages(receipt.trackingId, receipt.collectionType, isAdmin);
      setMessages(refreshed);
      setFollowUpPermissionError(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send follow-up message.';
      if (msg.includes('Missing or insufficient permissions')) {
        setFollowUpPermissionError(true);
        setErrorMsg('Follow-up rules need to be republished in Firebase Console (campuscare-ai-79679).');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSendingFollowUp(false);
    }
  };

  const currentStepIndex = receipt ? REPORT_STATUS_FLOW.indexOf(receipt.status) : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
      <div className="mb-8">
        <p className="text-xs font-medium text-blue-700 mb-1.5">Zero-Identity Status Lookup</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
          Track Your Anonymous Report
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Enter your Tracking ID to inspect current resolution stage, department assignment, and send PIN-verified
          anonymous follow-up notes.
        </p>
      </div>

      {/* Search Form */}
      <form onSubmit={handleSearch} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trackingInput}
              onChange={(e) => setTrackingInput(e.target.value.toUpperCase())}
              placeholder="Enter Tracking ID (e.g., CC-2026-1042)"
              aria-label="Report Tracking ID"
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 font-mono text-sm text-navy-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 h-11 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Check Status</span>
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Try NMIET demo IDs (demo PIN: <span className="font-mono font-semibold">123456</span>):</span>
          {DEMO_SAMPLE_IDS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                setTrackingInput(sample.id);
                void performLookup(sample.id);
              }}
              className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-blue-50 text-navy-900 font-mono transition-colors"
            >
              {sample.id} <span className="font-sans text-slate-500">· {sample.label}</span>
            </button>
          ))}
        </div>
      </form>

      {errorMsg && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {receipt && (
        <div className="space-y-6">
          {/* Status Summary Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-navy-900">{receipt.trackingId}</span>
                  <span>·</span>
                  <span>{receipt.category}</span>
                  {receipt.isDemo && (
                    <>
                      <span>·</span>
                      <span className="text-blue-700 font-semibold">Demo Data</span>
                    </>
                  )}
                </div>
                <h2 className="text-xl font-bold text-navy-900 mt-1">
                  {receipt.collectionType === 'sensitive'
                    ? 'Confidential Sensitive Report (Details Sealed)'
                    : reportDetails?.title || 'Campus Issue Report'}
                </h2>
              </div>
              <div className="flex items-center gap-4">
                <PriorityText priority={receipt.priority} />
                <StatusText status={receipt.status} />
              </div>
            </div>

            {/* 6-Stage Progress Stepper */}
            <div className="py-6">
              <p className="text-xs font-semibold text-slate-500 mb-4">Resolution Pipeline</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {REPORT_STATUS_FLOW.map((stage, idx) => {
                  const completed = idx <= currentStepIndex;
                  const isCurrent = idx === currentStepIndex;
                  return (
                    <div
                      key={stage}
                      className={`p-3 rounded-xl border text-xs transition-colors ${
                        isCurrent
                          ? 'border-navy-900 bg-navy-50 text-navy-900 font-semibold'
                          : completed
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 font-medium'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="tabular-nums font-mono text-[11px]">0{idx + 1}</span>
                        {completed && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                      </div>
                      <span>{stage}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Assigned Office & Official Note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Assigned Department / Committee</p>
                <p className="font-semibold text-navy-900 mt-1">{receipt.assignedDepartment || 'Pending Triage'}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Last Updated</p>
                <p className="font-semibold text-navy-900 mt-1 tabular-nums">
                  {new Date(receipt.updatedAtMs).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>
            </div>

            <div className="mt-4 p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-sm text-navy-900">
              <p className="text-xs font-semibold text-blue-900 mb-1">Official Status Note</p>
              <p className="leading-relaxed">{receipt.publicStatusNote}</p>
            </div>

            {receipt.collectionType === 'sensitive' && (
              <div className="mt-4 p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-navy-900 shrink-0 mt-0.5" />
                <span>
                  Because this is a confidential concern, full text and attachments are encrypted in a restricted
                  review queue accessible only to authorized NMIET committee administrators.
                </span>
              </div>
            )}

            {reportDetails && receipt.collectionType === 'standard' && (
              <div className="mt-5 pt-5 border-t border-slate-100 text-sm space-y-2">
                <p className="text-xs text-slate-500">
                  Location: <span className="text-navy-900 font-medium">{reportDetails.locationBuilding}</span>
                  {reportDetails.classroomNumber ? ` · ${reportDetails.classroomNumber}` : ''}
                </p>
                <p className="text-slate-700 leading-relaxed">{reportDetails.description}</p>
              </div>
            )}
          </div>

          {/* Anonymous Follow-up Section */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <div className="flex items-center gap-2.5 mb-2">
              <MessageSquarePlus className="w-5 h-5 text-blue-700" />
              <h3 className="text-lg font-semibold text-navy-900">Anonymous Follow-Up Channel</h3>
            </div>
            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              Send additional context or clarify urgency using your private 6-digit Follow-Up PIN.
            </p>

            {followUpPermissionError && (
              <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2.5 leading-relaxed">
                <p>
                  Follow-up history requires republishing the updated <span className="font-mono font-semibold">firestore.rules</span> on <span className="font-mono font-semibold">campuscare-ai-79679</span> (fixed the <span className="font-mono">followups</span> list rule).
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyRules()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 font-semibold hover:bg-amber-100 transition-colors"
                  >
                    {rulesCopied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{rulesCopied ? 'Rules Copied' : 'Copy Updated firestore.rules'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void performLookup(receipt.trackingId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Re-check Follow-Ups</span>
                  </button>
                </div>
              </div>
            )}

            {messages.length > 0 && (
              <div className="space-y-3 mb-6">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3.5 rounded-xl border text-sm ${
                      msg.senderType === 'admin'
                        ? 'bg-navy-50 border-blue-200 text-navy-900'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <span className="font-semibold text-navy-900">
                        {msg.senderType === 'admin' ? 'Campus Office Response' : 'Anonymous Reporter Follow-Up'}
                      </span>
                      <span className="tabular-nums">
                        {new Date(msg.createdAtMs).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <p className="leading-relaxed">{msg.message}</p>
                  </div>
                ))}
              </div>
            )}

            {followUpFeedback && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {followUpFeedback}
              </div>
            )}

            <form onSubmit={handleSendFollowUp} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={followUpPin}
                    onChange={(e) => setFollowUpPin(e.target.value)}
                    placeholder="6-digit PIN"
                    aria-label="Private Follow-Up PIN"
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 font-mono text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <input
                  type="text"
                  required
                  maxLength={1000}
                  value={followUpText}
                  onChange={(e) => setFollowUpText(e.target.value)}
                  placeholder="Write an anonymous follow-up message..."
                  aria-label="Follow-up message"
                  className="sm:col-span-2 h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={sendingFollowUp || receipt.isDemo}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 text-white text-xs font-semibold rounded-xl hover:bg-navy-800 transition-colors disabled:opacity-50 min-h-[40px]"
              >
                {sendingFollowUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{receipt.isDemo ? 'Demo Record (Submit a live report to test follow-up)' : 'Send Anonymous Follow-Up'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

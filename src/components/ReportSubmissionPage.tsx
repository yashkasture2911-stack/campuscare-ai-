import { ChangeEvent, FormEvent, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileImage,
  Info,
  Lock,
  Loader2,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  AiAnalysisResult,
  AppPage,
  CampusReport,
  CATEGORY_SUBCATEGORIES,
  NMIET_BUILDINGS,
  NMIET_DEPARTMENTS,
  ReportCategory,
  ReportType,
  UserRole,
} from '../types';
import {
  analyzeReportWithAi,
  compressImageToDataUrl,
  submitReportToFirestore,
} from '../services/reportService';
import { PriorityText } from './StatusBadge';

interface ReportSubmissionPageProps {
  defaultRole: UserRole;
  ownerUid?: string;
  prnNumber?: string;
  prnAuthToken?: string | null;
  existingReports: CampusReport[];
  onReportSubmitted: (trackingId: string) => void;
  onNavigate: (page: AppPage, trackingId?: string) => void;
}

const CATEGORIES = Object.keys(CATEGORY_SUBCATEGORIES) as ReportCategory[];

export function ReportSubmissionPage({
  defaultRole,
  ownerUid,
  prnNumber,
  prnAuthToken,
  existingReports,
  onReportSubmitted,
  onNavigate,
}: ReportSubmissionPageProps) {
  const [role, setRole] = useState<UserRole>(defaultRole);
  const [reportType, setReportType] = useState<ReportType>('complaint');
  const [category, setCategory] = useState<ReportCategory>('Infrastructure');
  const [subCategory, setSubCategory] = useState<string>(CATEGORY_SUBCATEGORIES['Infrastructure'][0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationBuilding, setLocationBuilding] = useState<string>(NMIET_BUILDINGS[0]);
  const [classroomNumber, setClassroomNumber] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [division, setDivision] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  const [aiResult, setAiResult] = useState<AiAnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState<{
    trackingId: string;
    followUpPin: string;
    isSensitive: boolean;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string>('');

  const isSensitiveSelection =
    reportType === 'sensitive_concern' ||
    ['Harassment reports', 'Bullying concerns', 'Discrimination concerns', 'Unfair treatment concerns'].includes(
      subCategory
    );

  const handleCategoryChange = (nextCategory: ReportCategory) => {
    setCategory(nextCategory);
    setSubCategory(CATEGORY_SUBCATEGORIES[nextCategory][0]);
    setAiResult(null);
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setAttachmentDataUrl(compressed.dataUrl);
      setAttachmentName(compressed.name);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const runAiPreview = async (): Promise<AiAnalysisResult | null> => {
    if (title.trim().length < 4 || description.trim().length < 10) {
      setErrorMsg('Please enter a descriptive title (at least 4 chars) and problem description (at least 10 chars) before running AI analysis.');
      return null;
    }
    setErrorMsg('');
    setAnalyzing(true);
    try {
      const result = await analyzeReportWithAi(
        {
          title: title.trim(),
          description: description.trim(),
          selectedCategory: category,
          subCategory,
          reportType,
          locationBuilding,
          classroomNumber,
          recentReportsSummary: existingReports.slice(0, 15).map((r) => ({
            trackingId: r.trackingId,
            title: r.title,
            category: r.category,
            locationBuilding: r.locationBuilding,
            classroomNumber: r.classroomNumber,
            status: r.status,
          })),
        },
        prnAuthToken
      );
      setAiResult(result);
      return result;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not run Gemini AI analysis.');
      return null;
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (title.trim().length < 4 || title.trim().length > 140) {
      setErrorMsg('Report title must be between 4 and 140 characters.');
      return;
    }
    if (description.trim().length < 10 || description.trim().length > 3000) {
      setErrorMsg('Problem description must be between 10 and 3000 characters.');
      return;
    }
    if (!locationBuilding) {
      setErrorMsg('Please select a campus building or location.');
      return;
    }

    setSubmitting(true);
    try {
      let currentAi = aiResult;
      if (!currentAi) {
        try {
          currentAi = await analyzeReportWithAi(
            {
              title: title.trim(),
              description: description.trim(),
              selectedCategory: category,
              subCategory,
              reportType,
              locationBuilding,
              classroomNumber,
              recentReportsSummary: existingReports.slice(0, 15).map((r) => ({
                trackingId: r.trackingId,
                title: r.title,
                category: r.category,
                locationBuilding: r.locationBuilding,
                classroomNumber: r.classroomNumber,
                status: r.status,
              })),
            },
            prnAuthToken
          );
          setAiResult(currentAi);
        } catch {
          // If AI endpoint is temporarily unavailable, proceed with user-selected classification so reporting never breaks.
          currentAi = null;
        }
      }

      const submitted = await submitReportToFirestore({
        uid: ownerUid,
        title: title.trim(),
        description: description.trim(),
        reporterRole: role,
        reportType,
        category,
        subCategory,
        locationBuilding,
        classroomNumber,
        department: isSensitiveSelection ? '' : department,
        academicYear: isSensitiveSelection ? '' : academicYear,
        division: isSensitiveSelection ? '' : division,
        attachmentDataUrl,
        attachmentName,
        aiResult: currentAi,
      });

      setReceipt({
        trackingId: submitted.trackingId,
        followUpPin: submitted.followUpPin,
        isSensitive: submitted.isSensitive,
      });
      onReportSubmitted(submitted.trackingId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyValue = async (label: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // clipboard blocked
    }
  };

  if (receipt) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 md:py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-navy-900">Report Submitted Anonymously</h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {receipt.isSensitive
              ? 'Your report was routed to the confidential review queue accessible only to explicitly authorized NMIET administrators. It will never appear on public campus boards.'
              : 'Your report is logged without any PRN, name, email, or phone number. Save your Tracking ID and private Follow-Up PIN below.'}
          </p>

          <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Unique Tracking ID</p>
                <p className="text-xl font-mono font-bold text-navy-900 tabular-nums mt-0.5">
                  {receipt.trackingId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyValue('id', receipt.trackingId)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                {copiedKey === 'id' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'id' ? 'Copied' : 'Copy ID'}</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Private Follow-Up PIN (shown once)</p>
                <p className="text-xl font-mono font-bold text-blue-700 tabular-nums mt-0.5">
                  {receipt.followUpPin}
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyValue('pin', receipt.followUpPin)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white rounded-lg text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                {copiedKey === 'pin' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'pin' ? 'Copied' : 'Copy PIN'}</span>
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => onNavigate('track', receipt.trackingId)}
              className="flex-1 px-5 py-3 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors"
            >
              Track This Report
            </button>
            <button
              type="button"
              onClick={() => {
                setReceipt(null);
                setTitle('');
                setDescription('');
                setClassroomNumber('');
                setAttachmentDataUrl('');
                setAttachmentName('');
                setAiResult(null);
              }}
              className="flex-1 px-5 py-3 border border-slate-300 bg-white text-navy-900 text-sm font-semibold rounded-xl hover:bg-slate-50 transition-colors"
            >
              Submit Another Report
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
      <div className="max-w-3xl mb-8">
        <p className="text-xs font-medium text-blue-700 mb-1.5">
          NMIET Talegaon Verified Campus Reporting {prnNumber ? `· Session PRN ${prnNumber}` : ''}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
          Submit a Campus Problem, Suggestion, or Concern
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Your College PRN verifies campus membership at sign-in, and is stripped before saving—no PRN, name, phone
          number, or email is stored inside any report. Sensitive reports automatically bypass public boards.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          {errorMsg && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Role & Report Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-semibold text-navy-900 mb-2">Your Campus Role</label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {[
                  { id: 'student' as UserRole, label: 'Student' },
                  { id: 'teacher' as UserRole, label: 'Teacher' },
                  { id: 'staff' as UserRole, label: 'Staff' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRole(item.id)}
                    className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
                      role === item.id
                        ? 'bg-white text-navy-900 shadow-sm'
                        : 'text-slate-600 hover:text-navy-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="report-type" className="block text-sm font-semibold text-navy-900 mb-2">
                Submission Type
              </label>
              <select
                id="report-type"
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ReportType)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="complaint">Complaint</option>
                <option value="maintenance">Maintenance Issue</option>
                <option value="suggestion">Constructive Suggestion</option>
                <option value="sensitive_concern">Sensitive Concern (Confidential)</option>
              </select>
            </div>
          </div>

          {/* Category & Sub-category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="category" className="block text-sm font-semibold text-navy-900 mb-2">
                Problem Category
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as ReportCategory)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="subcategory" className="block text-sm font-semibold text-navy-900 mb-2">
                Specific Issue
              </label>
              <select
                id="subcategory"
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CATEGORY_SUBCATEGORIES[category].map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isSensitiveSelection && (
            <div className="p-4 rounded-xl bg-navy-50 border border-blue-200 text-sm text-navy-900 flex items-start gap-3">
              <Lock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Confidential Routing Active</p>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  To protect your identity, department, year, and division fields are omitted. This report goes
                  exclusively to explicitly authorized impartial administrators—never to public feeds or automated
                  judgments.
                </p>
              </div>
            </div>
          )}

          {/* Title & Description */}
          <div>
            <label htmlFor="title" className="block text-sm font-semibold text-navy-900 mb-2">
              Report Title <span className="text-slate-400 font-normal">(required)</span>
            </label>
            <input
              id="title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Ceiling projector flickering in Block B Room 304"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="description" className="block text-sm font-semibold text-navy-900 mb-2">
              Describe the Problem <span className="text-slate-400 font-normal">(min 10 characters)</span>
            </label>
            <textarea
              id="description"
              required
              rows={5}
              maxLength={3000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what happened, when it occurs, and how it affects students or staff. Do not include your own name, PRN, or phone number."
              className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
            <div className="flex justify-between text-xs text-slate-400 mt-1">
              <span>Avoid entering personal identifiers</span>
              <span className="tabular-nums">{description.length} / 3000</span>
            </div>
          </div>

          {/* Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="building" className="block text-sm font-semibold text-navy-900 mb-2">
                Campus Building / Location
              </label>
              <select
                id="building"
                value={locationBuilding}
                onChange={(e) => setLocationBuilding(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {NMIET_BUILDINGS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="room" className="block text-sm font-semibold text-navy-900 mb-2">
                Classroom / Lab / Area Number <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="room"
                type="text"
                maxLength={40}
                value={classroomNumber}
                onChange={(e) => setClassroomNumber(e.target.value)}
                placeholder="e.g., Room 304, Lab 2, Gate 1"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Optional Academic Details (hidden for sensitive reports to protect identity) */}
          {!isSensitiveSelection && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-3">
                Optional Academic Context (leave blank anytime for extra privacy)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="dept" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Department
                  </label>
                  <select
                    id="dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Prefer not to say</option>
                    {NMIET_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="year" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Academic Year
                  </label>
                  <select
                    id="year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Prefer not to say</option>
                    <option value="FE (First Year)">FE (First Year)</option>
                    <option value="SE (Second Year)">SE (Second Year)</option>
                    <option value="TE (Third Year)">TE (Third Year)</option>
                    <option value="BE (Final Year)">BE (Final Year)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="division" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Division / Section
                  </label>
                  <input
                    id="division"
                    type="text"
                    maxLength={20}
                    value={division}
                    onChange={(e) => setDivision(e.target.value)}
                    placeholder="e.g., Div A"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Optional Image Attachment */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-sm font-semibold text-navy-900 mb-2">
              Optional Photo Evidence <span className="text-slate-400 font-normal">(compressed automatically)</span>
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-navy-900 hover:bg-slate-50 cursor-pointer min-h-[44px]">
                <Upload className="w-4 h-4 text-slate-600" />
                <span>{attachmentName ? 'Replace Photo' : 'Attach Photo'}</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="sr-only" />
              </label>
              {attachmentName && (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <FileImage className="w-4 h-4 text-blue-700" />
                  <span className="truncate max-w-[200px]">{attachmentName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentDataUrl('');
                      setAttachmentName('');
                    }}
                    className="text-red-600 font-semibold hover:underline"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={runAiPreview}
              disabled={analyzing || submitting}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 border border-blue-200 bg-blue-50 text-blue-900 text-sm font-semibold rounded-xl hover:bg-blue-100 transition-colors disabled:opacity-50 min-h-[44px]"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-blue-700" />}
              <span>{analyzing ? 'Analyzing with Gemini...' : 'Preview AI Triage'}</span>
            </button>

            <button
              type="submit"
              disabled={submitting || analyzing}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors disabled:opacity-50 min-h-[44px]"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              <span>{submitting ? 'Submitting Anonymously...' : 'Submit Anonymously'}</span>
            </button>
          </div>
        </form>

        {/* Gemini AI Assistant Sidebar */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center gap-2.5 text-navy-900 mb-3">
              <Sparkles className="w-5 h-5 text-blue-700" />
              <h2 className="text-base font-semibold">Gemini AI Triage Preview</h2>
            </div>

            {!aiResult && !analyzing && (
              <p className="text-sm text-slate-600 leading-relaxed">
                Click <strong>Preview AI Triage</strong> before submitting (or submit directly) to automatically
                classify your report, check for duplicate open campus issues, estimate operational priority, and
                suggest the responsible NMIET office.
              </p>
            )}

            {analyzing && (
              <div className="py-6 flex items-center gap-3 text-sm text-slate-600">
                <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
                <span>Analyzing report text and checking open campus tickets...</span>
              </div>
            )}

            {aiResult && !analyzing && (
              <div className="space-y-4 text-sm">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <span className="text-xs text-slate-500">Suggested Category</span>
                  <span className="font-semibold text-navy-900">
                    {aiResult.suggestedCategory} · {aiResult.suggestedSubCategory}
                  </span>
                </div>

                <div>
                  <p className="text-xs text-slate-500 mb-1">AI Neutral Summary</p>
                  <p className="text-slate-700 leading-relaxed">{aiResult.summary}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <PriorityText priority={aiResult.priority} />
                  <span className="text-xs font-medium text-navy-900">{aiResult.suggestedDepartment}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{aiResult.priorityReason}</p>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-semibold text-navy-900 mb-1">Duplicate Check</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{aiResult.duplicateExplanation}</p>
                  {aiResult.duplicateMatchIds.length > 0 && (
                    <p className="text-xs font-mono text-blue-700 mt-1">
                      Related IDs: {aiResult.duplicateMatchIds.join(', ')}
                    </p>
                  )}
                </div>

                {aiResult.moderationFlag && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-semibold">Flagged for Human Moderation</p>
                      <p className="mt-0.5">{aiResult.moderationReason}</p>
                    </div>
                  </div>
                )}

                {aiResult.requiresHumanSensitiveReview && (
                  <div className="p-3.5 rounded-xl bg-navy-50 border border-blue-200 text-navy-900 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <p className="font-semibold">Impartial Human Committee Required</p>
                      <p className="mt-0.5">
                        AI never adjudicates personal allegations. This will route privately to authorized human
                        reviewers.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-2xl p-5 text-xs text-slate-600 space-y-2 leading-relaxed">
            <div className="flex items-center gap-2 font-semibold text-navy-900 text-sm">
              <Info className="w-4 h-4 text-blue-700" />
              <span>What happens to your data?</span>
            </div>
            <p>
              Standard reports display only the title, description, building/room, category, and optional academic
              context on the campus dashboard—never any personal identity.
            </p>
            <p>
              Sensitive concerns are written to a restricted database collection readable only by authorized NMIET
              reviewers.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

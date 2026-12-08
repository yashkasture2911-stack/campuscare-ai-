import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  GitMerge,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Megaphone,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import firestoreRulesText from '../../firestore.rules?raw';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  BOOTSTRAPPED_ADMIN_PRN,
  BOOTSTRAPPED_ADMIN_PRNS,
  sendPasswordReset,
  signInWithEmail,
} from '../firebase';
import {
  AdminProfile,
  AppPage,
  CampusReport,
  CATEGORY_SUBCATEGORIES,
  NMIET_ASSIGNABLE_OFFICES,
  NMIET_BUILDINGS,
  NMIET_DEPARTMENTS,
  REPORT_STATUS_FLOW,
  ReportCategory,
  ReportPriority,
  ReportStatus,
} from '../types';
import {
  adminCreateCompletedReport,
  adminDeleteReport,
  adminUpdateReport,
  createAnnouncement,
  exportAnonymizedReportsCsv,
  grantAuthorizedEmail,
  listAuthorizedEmails,
  revokeAuthorizedEmail,
  seedDemoDataToFirestore,
} from '../services/reportService';
import { PriorityText, StatusText } from './StatusBadge';

interface AdminDashboardPageProps {
  reports: CampusReport[];
  sensitiveCount: number;
  userEmail: string | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  canViewSensitive: boolean;
  adminProfile: AdminProfile | null;
  authLoading: boolean;
  firestorePermissionDenied?: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRefreshData: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

const CATEGORIES = Object.keys(CATEGORY_SUBCATEGORIES) as ReportCategory[];

function formatAdminAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Firebase Auth rejected the email or password (note: if you signed in with Google earlier, Firebase automatically unlinks your old password for security). Click "Sign in with Authorized Google Account" below, or click "Forgot password? Send reset email" to set/re-link your password.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled yet in Firebase Console (campuscare-ai-79679 → Authentication → Sign-in method).';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('FIRESTORE_PERMISSION_DENIED')) {
    return 'Firestore access on campuscare-ai-79679 is blocked by rules. Copy and publish firestore.rules in Firebase Console.';
  }
  return raw;
}

export function AdminDashboardPage({
  reports,
  sensitiveCount,
  userEmail,
  isAdmin,
  isSuperAdmin,
  canViewSensitive,
  adminProfile,
  authLoading,
  firestorePermissionDenied,
  onSignIn,
  onSignOut,
  onRefreshData,
  onNavigate,
}: AdminDashboardPageProps) {
  const [adminLoginEmail, setAdminLoginEmail] = useState('');
  const [adminLoginPassword, setAdminLoginPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminLoginPrn, setAdminLoginPrn] = useState('');
  const [adminLoggingIn, setAdminLoggingIn] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState('');
  const [adminResetMsg, setAdminResetMsg] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'All' | ReportCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | ReportStatus>('All');
  const [completedSearch, setCompletedSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'queue' | 'completed' | 'add_completed' | 'announcements' | 'access'>(
    'completed'
  );

  const [editingReport, setEditingReport] = useState<CampusReport | null>(null);
  const [editStatus, setEditStatus] = useState<ReportStatus>('Submitted');
  const [editPriority, setEditPriority] = useState<ReportPriority>('Medium');
  const [editDept, setEditDept] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editMergeId, setEditMergeId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add New Completed Form State
  const [compTitle, setCompTitle] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compCategory, setCompCategory] = useState<ReportCategory>('Infrastructure');
  const [compSubCategory, setCompSubCategory] = useState<string>(CATEGORY_SUBCATEGORIES['Infrastructure'][0]);
  const [compType, setCompType] = useState<'maintenance' | 'complaint' | 'suggestion'>('maintenance');
  const [compBuilding, setCompBuilding] = useState<string>(NMIET_BUILDINGS[0]);
  const [compRoom, setCompRoom] = useState('');
  const [compDepartment, setCompDepartment] = useState<string>(NMIET_DEPARTMENTS[0]);
  const [compAssignedOffice, setCompAssignedOffice] = useState<string>(NMIET_ASSIGNABLE_OFFICES[0]);
  const [compPriority, setCompPriority] = useState<ReportPriority>('Medium');
  const [compStatus, setCompStatus] = useState<'Resolved' | 'Closed'>('Resolved');
  const [compResolutionNotes, setCompResolutionNotes] = useState('');
  const [creatingCompleted, setCreatingCompleted] = useState(false);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState<string>('Infrastructure');
  const [annDept, setAnnDept] = useState<string>(NMIET_ASSIGNABLE_OFFICES[0]);
  const [postingAnn, setPostingAnn] = useState(false);

  const [authorizedList, setAuthorizedList] = useState<AdminProfile[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminProfile['role']>('department_admin');
  const [newAdminDept, setNewAdminDept] = useState<string>(NMIET_ASSIGNABLE_OFFICES[0]);
  const [newCanSensitive, setNewCanSensitive] = useState(false);
  const [savingAccess, setSavingAccess] = useState(false);

  const [seeding, setSeeding] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [rulesCopied, setRulesCopied] = useState(false);

  useEffect(() => {
    if (isSuperAdmin && activeTab === 'access') {
      listAuthorizedEmails()
        .then(setAuthorizedList)
        .catch((err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to load access list.'));
    }
  }, [isSuperAdmin, activeTab]);

  const kpis = useMemo(() => {
    const total = reports.length;
    const pending = reports.filter(
      (r) => r.status === 'Submitted' || r.status === 'Assigned' || r.status === 'In Progress'
    ).length;
    const underReview = reports.filter((r) => r.status === 'Under Review').length;
    const resolved = reports.filter((r) => r.status === 'Resolved' || r.status === 'Closed').length;
    const highPriority = reports.filter((r) => r.priority === 'High' || r.priority === 'Critical').length;
    return { total, pending, underReview, resolved, highPriority };
  }, [reports]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (catFilter !== 'All' && r.category !== catFilter) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          r.trackingId.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.locationBuilding.toLowerCase().includes(q) ||
          r.assignedDepartment.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [reports, catFilter, statusFilter, searchQuery]);

  const completedReports = useMemo(() => {
    return reports.filter((r) => {
      if (r.status !== 'Resolved' && r.status !== 'Closed') return false;
      if (completedSearch.trim()) {
        const q = completedSearch.toLowerCase();
        return (
          r.trackingId.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.locationBuilding.toLowerCase().includes(q) ||
          r.assignedDepartment.toLowerCase().includes(q) ||
          r.resolutionNotes.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reports, completedSearch]);

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setRulesCopied(true);
      setTimeout(() => setRulesCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleAdminEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAdminLoginError('');
    const cleanEmail = adminLoginEmail.trim().toLowerCase();
    const cleanPrn = adminLoginPrn.replace(/\s+/g, '').toUpperCase();

    if (!cleanEmail) {
      setAdminLoginError('Please enter your administrator email.');
      return;
    }
    if (cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && !BOOTSTRAPPED_ADMIN_PRNS.includes(cleanPrn)) {
      setAdminLoginError(
        'Admin PRN does not match the authorized NMIET administrator record. Check for typos or browser autofill.'
      );
      return;
    }
    if (!/^[A-Z0-9\-]{6,24}$/.test(cleanPrn)) {
      setAdminLoginError('Enter a valid administrator PRN / Staff ID.');
      return;
    }

    setAdminResetMsg('');
    setAdminLoggingIn(true);
    try {
      await signInWithEmail(cleanEmail, adminLoginPassword);
    } catch (err) {
      setAdminLoginError(formatAdminAuthError(err));
    } finally {
      setAdminLoggingIn(false);
    }
  };

  const handleSendAdminPasswordReset = async () => {
    setAdminLoginError('');
    setAdminResetMsg('');
    const typed = adminLoginEmail.trim();
    const targetEmail =
      typed && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) ? typed : BOOTSTRAPPED_ADMIN_EMAIL;
    setSendingReset(true);
    try {
      await sendPasswordReset(targetEmail);
      setAdminResetMsg(`Password reset email sent to ${targetEmail}. Check your inbox (and spam) to set your password.`);
    } catch (err) {
      setAdminLoginError(formatAdminAuthError(err));
    } finally {
      setSendingReset(false);
    }
  };

  const openEditor = (r: CampusReport) => {
    setEditingReport(r);
    setEditStatus(r.status);
    setEditPriority(r.priority);
    setEditDept(r.assignedDepartment || NMIET_ASSIGNABLE_OFFICES[0]);
    setEditNotes(r.resolutionNotes || '');
    setEditMergeId(r.mergedIntoId || '');
    setErrorMsg('');
  };

  const handleSaveReportEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setErrorMsg('');
    setFeedbackMsg('');
    if (editingReport.isDemo && editingReport.id.startsWith('demo-report-')) {
      setErrorMsg('Seed sample data into Firestore first to persist edits, or add/edit a live report.');
      return;
    }
    setSavingEdit(true);
    try {
      await adminUpdateReport({
        reportId: editingReport.id,
        trackingId: editingReport.trackingId,
        status: editStatus,
        priority: editPriority,
        assignedDepartment: editDept,
        resolutionNotes: editNotes,
        mergedIntoId: editMergeId,
      });
      setFeedbackMsg(`Updated ${editingReport.trackingId} (${editStatus}).`);
      setEditingReport(null);
      await onRefreshData();
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickStatusChange = async (r: CampusReport, nextStatus: ReportStatus) => {
    setErrorMsg('');
    setFeedbackMsg('');
    if (r.isDemo && r.id.startsWith('demo-report-')) {
      setErrorMsg('Seed sample data into Firestore first before updating demo records.');
      return;
    }
    try {
      await adminUpdateReport({
        reportId: r.id,
        trackingId: r.trackingId,
        status: nextStatus,
        priority: r.priority,
        assignedDepartment: r.assignedDepartment || NMIET_ASSIGNABLE_OFFICES[0],
        resolutionNotes: r.resolutionNotes || `Status updated to ${nextStatus} by Administrator.`,
        mergedIntoId: r.mergedIntoId || '',
      });
      setFeedbackMsg(`Moved ${r.trackingId} to ${nextStatus}.`);
      await onRefreshData();
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    }
  };

  const handleDeleteReport = async (r: CampusReport) => {
    setErrorMsg('');
    setFeedbackMsg('');
    if (r.isDemo && r.id.startsWith('demo-report-')) {
      setErrorMsg('Demo preview items cannot be deleted until seeded into Firestore.');
      setConfirmDeleteId(null);
      return;
    }
    setDeletingId(r.id);
    try {
      await adminDeleteReport(r.id, r.trackingId);
      setConfirmDeleteId(null);
      setFeedbackMsg(`Deleted report ${r.trackingId}.`);
      await onRefreshData();
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateCompletedReport = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');

    if (compTitle.trim().length < 4 || compTitle.trim().length > 140) {
      setErrorMsg('Title must be between 4 and 140 characters.');
      return;
    }
    if (compDesc.trim().length < 10 || compDesc.trim().length > 3000) {
      setErrorMsg('Issue summary / work details must be between 10 and 3000 characters.');
      return;
    }
    if (compResolutionNotes.trim().length < 5) {
      setErrorMsg('Please enter resolution / completion notes (at least 5 characters).');
      return;
    }

    setCreatingCompleted(true);
    try {
      const created = await adminCreateCompletedReport({
        title: compTitle,
        description: compDesc,
        category: compCategory,
        subCategory: compSubCategory,
        reportType: compType,
        locationBuilding: compBuilding,
        classroomNumber: compRoom,
        department: compDepartment,
        assignedDepartment: compAssignedOffice,
        priority: compPriority,
        status: compStatus,
        resolutionNotes: compResolutionNotes,
      });
      setCompTitle('');
      setCompDesc('');
      setCompRoom('');
      setCompResolutionNotes('');
      setFeedbackMsg(`Added new completed record ${created.trackingId} (${compStatus}).`);
      setActiveTab('completed');
      await onRefreshData();
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    } finally {
      setCreatingCompleted(false);
    }
  };

  const handleSeedDemo = async () => {
    setErrorMsg('');
    setFeedbackMsg('');
    setSeeding(true);
    try {
      const count = await seedDemoDataToFirestore();
      if (count === 0) {
        setFeedbackMsg('NMIET sample dataset is already seeded in Firestore.');
      } else {
        setFeedbackMsg(`Seeded ${count} realistic NMIET campus sample reports and announcements into Firestore.`);
      }
      await onRefreshData();
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    } finally {
      setSeeding(false);
    }
  };

  const handlePostAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');
    if (annTitle.trim().length < 4 || annBody.trim().length < 10) {
      setErrorMsg('Announcement title (>= 4 chars) and body (>= 10 chars) are required.');
      return;
    }
    setPostingAnn(true);
    try {
      await createAnnouncement({
        title: annTitle,
        body: annBody,
        category: annCategory,
        department: annDept,
        isPinned: true,
      });
      setAnnTitle('');
      setAnnBody('');
      setFeedbackMsg('Campus announcement published.');
      await onRefreshData();
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    } finally {
      setPostingAnn(false);
    }
  };

  const handleGrantAccess = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedbackMsg('');
    if (!newAdminEmail.includes('@') || newAdminName.trim().length < 2) {
      setErrorMsg('Enter a valid staff email and full name.');
      return;
    }
    setSavingAccess(true);
    try {
      await grantAuthorizedEmail({
        email: newAdminEmail,
        displayName: newAdminName,
        role: newAdminRole,
        department: newAdminDept,
        canViewSensitive: newCanSensitive,
      });
      setNewAdminEmail('');
      setNewAdminName('');
      setNewCanSensitive(false);
      setFeedbackMsg('Authorized reviewer permissions saved.');
      const updated = await listAuthorizedEmails();
      setAuthorizedList(updated);
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    } finally {
      setSavingAccess(false);
    }
  };

  const handleRevokeAccess = async (email: string) => {
    try {
      await revokeAuthorizedEmail(email);
      setAuthorizedList((prev) => prev.filter((item) => item.email !== email));
      setFeedbackMsg(`Revoked access for ${email}.`);
    } catch (err) {
      setErrorMsg(formatAdminAuthError(err));
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 flex items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-navy-900" />
        <span className="text-sm">Verifying administrator credentials...</span>
      </div>
    );
  }

  if (!userEmail) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-navy-50 text-navy-900 flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-navy-900">NMIET Admin-Only Portal Sign-In</h1>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            Authorized campus administrators only. Sign in with your Admin Email, Password, and Admin PRN to view all
            completed issues, manage statuses, and log new completed resolutions.
          </p>

          {adminLoginError && (
            <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed space-y-2">
              <p>{adminLoginError}</p>
              <button
                type="button"
                disabled={sendingReset}
                onClick={() => void handleSendAdminPasswordReset()}
                className="font-semibold text-blue-700 hover:underline disabled:opacity-50"
              >
                {sendingReset ? 'Sending reset email...' : 'Reset Admin Password via Email'}
              </button>
            </div>
          )}

          {adminResetMsg && (
            <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
              {adminResetMsg}
            </div>
          )}

          <form onSubmit={handleAdminEmailLogin} className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Administrator Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={adminLoginEmail}
                  onChange={(e) => setAdminLoginEmail(e.target.value)}
                  placeholder="admin@nmiet.edu.in"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-navy-900">
                  Administrator Password
                </label>
                <button
                  type="button"
                  disabled={sendingReset || adminLoggingIn}
                  onClick={() => void handleSendAdminPasswordReset()}
                  className="text-xs font-semibold text-blue-700 hover:text-navy-900 underline underline-offset-2 disabled:opacity-50"
                >
                  {sendingReset ? 'Sending reset...' : 'Forgot password? Send reset email'}
                </button>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-password"
                  name="password"
                  type={showAdminPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={adminLoginPassword}
                  onChange={(e) => setAdminLoginPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-300 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPassword((prev) => !prev)}
                  aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
                >
                  {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="admin-prn" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Administrator PRN Number
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-prn"
                  name="campus_admin_prn"
                  type="text"
                  autoComplete="off"
                  required
                  maxLength={24}
                  value={adminLoginPrn}
                  onChange={(e) => setAdminLoginPrn(e.target.value.toUpperCase())}
                  placeholder="Enter admin PRN number"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 font-mono text-sm text-navy-900 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={adminLoggingIn}
              className="w-full h-11 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {adminLoggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>Sign In to Admin Portal</span>
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={onSignIn}
            className="w-full h-11 inline-flex items-center justify-center gap-2 px-5 border border-slate-300 bg-white text-navy-900 text-sm font-semibold rounded-xl hover:bg-slate-50 transition-colors"
          >
            <span>Sign in with Authorized Google Account</span>
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-navy-900">Administrator Authorization Required</h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            Signed in as <strong className="text-navy-900">{userEmail}</strong>, which is not authorized for the Admin
            Portal. Sign out and sign in using your authorized administrator credentials.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-navy-900 hover:bg-slate-50"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out & Switch to Admin</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-4 py-2.5 bg-navy-900 text-white rounded-xl text-sm font-semibold hover:bg-navy-800"
            >
              Go to Campus Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const showRulesBanner =
    Boolean(firestorePermissionDenied) ||
    errorMsg.includes('firestore.rules') ||
    errorMsg.includes('Missing or insufficient permissions');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-8">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1">
            Admin Session: {adminProfile?.displayName || userEmail} · PRN {BOOTSTRAPPED_ADMIN_PRN} ·{' '}
            {adminProfile?.role.replace('_', ' ')}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
            Administrator Portal & Completed Issues Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('add_completed')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 text-white text-xs font-semibold rounded-xl hover:bg-emerald-800 transition-colors min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Completed</span>
          </button>
          {canViewSensitive && (
            <button
              type="button"
              onClick={() => onNavigate('sensitive')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-xs font-semibold rounded-xl hover:bg-navy-800 transition-colors min-h-[40px]"
            >
              <Shield className="w-4 h-4 text-blue-200" />
              <span>Sensitive Queue ({sensitiveCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSeedDemo}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 bg-white text-navy-900 text-xs font-semibold rounded-xl hover:bg-slate-50 min-h-[40px] disabled:opacity-50"
          >
            {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4 text-blue-700" />}
            <span>Seed Sample Data</span>
          </button>
          <button
            type="button"
            onClick={() => exportAnonymizedReportsCsv(reports)}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 bg-white text-navy-900 text-xs font-semibold rounded-xl hover:bg-slate-50 min-h-[40px]"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-600 hover:text-navy-900 min-h-[40px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total Standard Reports', value: kpis.total },
          { label: 'Completed (Resolved / Closed)', value: kpis.resolved },
          { label: 'Pending / Active', value: kpis.pending },
          { label: 'Under Review', value: kpis.underReview },
          { label: 'High & Critical Priority', value: kpis.highPriority },
        ].map((stat) => (
          <div key={stat.label} className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-2xl font-bold text-navy-900 tabular-nums">{stat.value}</p>
            <p className="text-xs text-slate-600 mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
          {feedbackMsg}
        </div>
      )}
      {(errorMsg || showRulesBanner) && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 space-y-3">
          <p>
            {errorMsg ||
              'Firestore rules on campuscare-ai-79679 need to be published before saving or modifying records.'}
          </p>
          {showRulesBanner && (
            <button
              type="button"
              onClick={() => void handleCopyRules()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-300 text-xs text-red-900 font-semibold hover:bg-red-100"
            >
              {rulesCopied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{rulesCopied ? 'Rules Copied' : 'Copy firestore.rules'}</span>
            </button>
          )}
        </div>
      )}

      {/* Segmented Console Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('completed')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'completed' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          All Completed ({kpis.resolved})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('add_completed')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'add_completed' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          Add New Completed
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'queue' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          All Reports ({kpis.total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('announcements')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'announcements' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
          }`}
        >
          Post Campus Notice
        </button>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('access')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
              activeTab === 'access' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Role & Sensitive Access
          </button>
        )}
      </div>

      {/* Tab: Manage All Completed Reports */}
      {activeTab === 'completed' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={completedSearch}
                onChange={(e) => setCompletedSearch(e.target.value)}
                placeholder="Search completed issues by Tracking ID, title, building, or resolution note..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('add_completed')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-navy-900 text-white text-xs font-semibold rounded-xl hover:bg-navy-800 min-h-[40px] shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Completed Record</span>
            </button>
          </div>

          {completedReports.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-3" />
              <p className="text-base font-semibold text-navy-900">No completed reports match your search</p>
              <p className="text-sm text-slate-600 mt-1">
                Mark active reports as Resolved/Closed or click Add New Completed to log one directly.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-4">Tracking ID</th>
                      <th className="py-3.5 px-4">Completed Issue & Resolution Notes</th>
                      <th className="py-3.5 px-4">Office & Building</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {completedReports.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-4 px-4 font-mono text-xs font-semibold text-navy-900 whitespace-nowrap align-top">
                          {r.trackingId}
                          {r.isDemo && (
                            <span className="block font-sans text-[11px] text-blue-700 font-normal mt-0.5">
                              Demo Data
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-4 max-w-md align-top">
                          <p className="font-semibold text-navy-900">{r.title}</p>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            {r.resolutionNotes || 'Marked completed by campus administration.'}
                          </p>
                        </td>
                        <td className="py-4 px-4 text-xs text-slate-700 align-top">
                          <p className="font-medium text-navy-900">{r.assignedDepartment || 'Central Admin'}</p>
                          <p className="text-slate-500 mt-0.5">
                            {r.locationBuilding} {r.classroomNumber ? `· ${r.classroomNumber}` : ''}
                          </p>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap align-top">
                          <StatusText status={r.status} />
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap align-top">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditor(r)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-navy-900 hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleQuickStatusChange(r, r.status === 'Resolved' ? 'Closed' : 'Resolved')
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                            >
                              {r.status === 'Resolved' ? 'Close' : 'Set Resolved'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleQuickStatusChange(r, 'In Progress')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                              title="Reopen ticket back to In Progress"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reopen</span>
                            </button>
                            {confirmDeleteId === r.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={deletingId === r.id}
                                  onClick={() => void handleDeleteReport(r)}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50"
                                >
                                  {deletingId === r.id ? 'Deleting...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 text-xs text-slate-500 hover:text-navy-900"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(r.id)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                                aria-label={`Delete ${r.trackingId}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Add New Completed Report from Admin End */}
      {activeTab === 'add_completed' && (
        <form
          onSubmit={handleCreateCompletedReport}
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-3xl space-y-5"
        >
          <div className="flex items-center gap-2.5 text-navy-900 pb-3 border-b border-slate-100">
            <CheckCircle2 className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 className="text-lg font-semibold">Add New Completed Issue from Admin End</h2>
              <p className="text-xs text-slate-500">
                Publishes a verified Resolved or Closed campus resolution directly to Firestore with an official
                Tracking ID.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="comp-title" className="block text-xs font-semibold text-navy-900 mb-1.5">
              Completed Issue Title
            </label>
            <input
              id="comp-title"
              type="text"
              required
              maxLength={140}
              value={compTitle}
              onChange={(e) => setCompTitle(e.target.value)}
              placeholder="e.g., Replaced faulty ceiling fan and regulator in Block A Room 204"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-navy-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="comp-cat" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Category
              </label>
              <select
                id="comp-cat"
                value={compCategory}
                onChange={(e) => {
                  const next = e.target.value as ReportCategory;
                  setCompCategory(next);
                  setCompSubCategory(CATEGORY_SUBCATEGORIES[next][0]);
                }}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comp-sub" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Sub-Category
              </label>
              <select
                id="comp-sub"
                value={compSubCategory}
                onChange={(e) => setCompSubCategory(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {CATEGORY_SUBCATEGORIES[compCategory].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comp-type" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Issue Type
              </label>
              <select
                id="comp-type"
                value={compType}
                onChange={(e) => setCompType(e.target.value as 'maintenance' | 'complaint' | 'suggestion')}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="maintenance">Maintenance</option>
                <option value="complaint">Complaint</option>
                <option value="suggestion">Suggestion</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="comp-building" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Campus Building
              </label>
              <select
                id="comp-building"
                value={compBuilding}
                onChange={(e) => setCompBuilding(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {NMIET_BUILDINGS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comp-room" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Room / Lab / Area
              </label>
              <input
                id="comp-room"
                type="text"
                maxLength={40}
                value={compRoom}
                onChange={(e) => setCompRoom(e.target.value)}
                placeholder="e.g., Room 204 or Main Corridor"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="comp-office" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Completed By / Assigned Office
              </label>
              <select
                id="comp-office"
                value={compAssignedOffice}
                onChange={(e) => setCompAssignedOffice(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {NMIET_ASSIGNABLE_OFFICES.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comp-priority" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Priority
              </label>
              <select
                id="comp-priority"
                value={compPriority}
                onChange={(e) => setCompPriority(e.target.value as ReportPriority)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {(['Low', 'Medium', 'High', 'Critical'] as ReportPriority[]).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comp-status" className="block text-xs font-semibold text-navy-900 mb-1.5">
                Completion Status
              </label>
              <select
                id="comp-status"
                value={compStatus}
                onChange={(e) => setCompStatus(e.target.value as 'Resolved' | 'Closed')}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="comp-dept" className="block text-xs font-semibold text-navy-900 mb-1.5">
              Academic / Campus Department
            </label>
            <select
              id="comp-dept"
              value={compDepartment}
              onChange={(e) => setCompDepartment(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {NMIET_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="comp-desc" className="block text-xs font-semibold text-navy-900 mb-1.5">
              Issue Background / Description <span className="font-normal text-slate-400">(min 10 characters)</span>
            </label>
            <textarea
              id="comp-desc"
              required
              rows={3}
              maxLength={3000}
              value={compDesc}
              onChange={(e) => setCompDesc(e.target.value)}
              placeholder="Describe the reported campus problem or maintenance inspection item..."
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label htmlFor="comp-notes" className="block text-xs font-semibold text-navy-900 mb-1.5">
              Resolution / Completion Notes <span className="font-normal text-slate-400">(shown to campus users)</span>
            </label>
            <textarea
              id="comp-notes"
              required
              rows={3}
              maxLength={1500}
              value={compResolutionNotes}
              onChange={(e) => setCompResolutionNotes(e.target.value)}
              placeholder="Describe the exact fix completed, parts replaced, and date verified..."
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={creatingCompleted}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 text-white text-sm font-semibold rounded-xl hover:bg-emerald-800 disabled:opacity-50"
            >
              {creatingCompleted ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{creatingCompleted ? 'Saving Completed Record...' : 'Publish Completed Record'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('completed')}
              className="px-4 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold text-navy-900 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {activeTab === 'queue' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, title, building, or assigned office..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'All' | ReportCategory)}
              className="h-10 px-3 rounded-lg border border-slate-200 text-sm text-navy-900 bg-white"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | ReportStatus)}
              className="h-10 px-3 rounded-lg border border-slate-200 text-sm text-navy-900 bg-white"
            >
              <option value="All">All Statuses</option>
              {REPORT_STATUS_FLOW.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Data Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-4">Tracking ID</th>
                    <th className="py-3.5 px-4">Issue & Location</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Priority</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Assigned Office</th>
                    <th className="py-3.5 px-4 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredReports.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-navy-900 whitespace-nowrap">
                        {r.trackingId}
                        {r.isDemo && <span className="block font-sans text-[11px] text-blue-700 font-normal">Demo Data</span>}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="font-semibold text-navy-900 truncate">{r.title}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {r.locationBuilding} {r.classroomNumber ? `· ${r.classroomNumber}` : ''}
                        </p>
                        {r.mergedIntoId && (
                          <p className="text-[11px] text-indigo-700 font-mono mt-0.5">
                            Merged into {r.mergedIntoId}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">{r.category}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <PriorityText priority={r.priority} />
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusText status={r.status} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">{r.assignedDepartment || 'Unassigned'}</td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditor(r)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-navy-900 hover:bg-slate-100"
                        >
                          Update
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'announcements' && (
        <form onSubmit={handlePostAnnouncement} className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl space-y-4">
          <div className="flex items-center gap-2 text-navy-900">
            <Megaphone className="w-5 h-5 text-blue-700" />
            <h2 className="text-lg font-semibold">Publish Campus Announcement</h2>
          </div>
          <div>
            <label className="block text-xs font-semibold text-navy-900 mb-1.5">Announcement Title</label>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="e.g., Block B Room 304 Projector Replaced"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1.5">Category</label>
              <select
                value={annCategory}
                onChange={(e) => setAnnCategory(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1.5">Issuing Office</label>
              <select
                value={annDept}
                onChange={(e) => setAnnDept(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {NMIET_ASSIGNABLE_OFFICES.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-navy-900 mb-1.5">Announcement Details</label>
            <textarea
              required
              rows={4}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Share verified resolution updates or scheduled maintenance windows..."
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={postingAnn}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 disabled:opacity-50"
          >
            {postingAnn ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>Publish to Dashboard</span>
          </button>
        </form>
      )}

      {activeTab === 'access' && isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleGrantAccess} className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-navy-900">
              <UserPlus className="w-5 h-5 text-blue-700" />
              <h2 className="text-base font-semibold">Authorize Staff / Committee Reviewer</h2>
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">Google Email</label>
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="faculty.name@nmiet.edu.in"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-navy-900 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Prof. A. Kulkarni"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Role</label>
                <select
                  value={newAdminRole}
                  onChange={(e) => setNewAdminRole(e.target.value as AdminProfile['role'])}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="department_admin">Department Admin</option>
                  <option value="sensitive_reviewer">Sensitive Reviewer</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-navy-900 mb-1">Department</label>
                <select
                  value={newAdminDept}
                  onChange={(e) => setNewAdminDept(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  {NMIET_ASSIGNABLE_OFFICES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={newCanSensitive}
                onChange={(e) => setNewCanSensitive(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              <span>Explicitly grant access to Sensitive Report Review queue</span>
            </label>
            <button
              type="submit"
              disabled={savingAccess}
              className="w-full h-10 bg-navy-900 text-white text-xs font-semibold rounded-xl hover:bg-navy-800 disabled:opacity-50"
            >
              {savingAccess ? 'Saving...' : 'Grant Access'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-base font-semibold text-navy-900 mb-4">Authorized NMIET Reviewers</h2>
            {authorizedList.length === 0 ? (
              <p className="text-sm text-slate-500">Only the bootstrapped Super Admin is currently configured.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {authorizedList.map((member) => (
                  <div key={member.email} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-navy-900">{member.displayName}</p>
                      <p className="text-xs text-slate-500">
                        {member.email} · {member.role} ·{' '}
                        {member.canViewSensitive ? 'Sensitive Access Enabled' : 'Standard Admin'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeAccess(member.email)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                      aria-label={`Revoke access for ${member.email}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Report Update Modal */}
      {editingReport && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <p className="text-xs font-mono text-blue-700 font-semibold">{editingReport.trackingId}</p>
                <h3 className="text-lg font-bold text-navy-900 mt-0.5">{editingReport.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                className="text-xs font-semibold text-slate-500 hover:text-navy-900"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveReportEdit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-navy-900 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ReportStatus)}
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
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as ReportPriority)}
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
                <label className="block text-xs font-semibold text-navy-900 mb-1">Assign Department / Office</label>
                <select
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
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
                <label className="block text-xs font-semibold text-navy-900 mb-1">
                  Resolution / Status Notes <span className="font-normal text-slate-400">(visible on tracking ID)</span>
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Describe action taken or next scheduled inspection..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-navy-900 mb-1">
                  <GitMerge className="w-3.5 h-3.5 text-indigo-700" />
                  <span>Merge Duplicate Into Tracking ID (optional)</span>
                </label>
                <input
                  type="text"
                  value={editMergeId}
                  onChange={(e) => setEditMergeId(e.target.value.toUpperCase())}
                  placeholder="e.g., CC-2026-1042"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-sm"
                />
              </div>

              <div className="pt-3 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingReport(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-navy-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 bg-navy-900 text-white rounded-xl text-xs font-semibold hover:bg-navy-800 disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

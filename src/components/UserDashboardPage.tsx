import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FilePlus2,
  Megaphone,
  Search,
  SearchCheck,
  ThumbsUp,
} from 'lucide-react';
import {
  AppPage,
  CampusAnnouncement,
  CampusReport,
  CATEGORY_SUBCATEGORIES,
  ReportCategory,
  UserProfile,
  UserSubmissionRef,
} from '../types';
import { PriorityText, StatusText } from './StatusBadge';

interface UserDashboardPageProps {
  reports: CampusReport[];
  announcements: CampusAnnouncement[];
  userProfile: UserProfile | null;
  mySubmissions: UserSubmissionRef[];
  onUpvote: (reportId: string) => Promise<void>;
  onNavigate: (page: AppPage, trackingId?: string) => void;
}

const ALL_CATEGORIES = Object.keys(CATEGORY_SUBCATEGORIES) as ReportCategory[];

export function UserDashboardPage({
  reports,
  announcements,
  userProfile,
  mySubmissions,
  onUpvote,
  onNavigate,
}: UserDashboardPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | ReportCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [upvotedIds, setUpvotedIds] = useState<Record<string, boolean>>({});

  // Never expose sensitive reports in user dashboard
  const publicReports = useMemo(() => reports.filter((r) => !r.isSensitive), [reports]);

  const myEnrichedSubmissions = useMemo(() => {
    return mySubmissions.map((sub) => {
      const matched = publicReports.find((r) => r.trackingId === sub.trackingId);
      const isCompleted = matched ? matched.status === 'Resolved' || matched.status === 'Closed' : false;
      return {
        ...sub,
        status: matched?.status || (sub.isSensitive ? 'Under Review' : 'Submitted'),
        resolutionNotes: matched?.resolutionNotes || '',
        isCompleted,
      };
    });
  }, [mySubmissions, publicReports]);

  const myCompletedCount = useMemo(
    () => myEnrichedSubmissions.filter((item) => item.isCompleted).length,
    [myEnrichedSubmissions]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of ALL_CATEGORIES) counts[cat] = 0;
    for (const r of publicReports) {
      counts[r.category] = (counts[r.category] || 0) + 1;
    }
    return counts;
  }, [publicReports]);

  const filteredReports = useMemo(() => {
    return publicReports.filter((r) => {
      if (selectedCategory !== 'All' && r.category !== selectedCategory) return false;
      const isRes = r.status === 'Resolved' || r.status === 'Closed';
      if (statusFilter === 'open' && isRes) return false;
      if (statusFilter === 'resolved' && !isRes) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          r.title.toLowerCase().includes(q) ||
          r.trackingId.toLowerCase().includes(q) ||
          r.locationBuilding.toLowerCase().includes(q) ||
          r.subCategory.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [publicReports, selectedCategory, statusFilter, searchQuery]);

  const resolvedHighlights = useMemo(
    () => publicReports.filter((r) => r.status === 'Resolved' || r.status === 'Closed').slice(0, 4),
    [publicReports]
  );

  const handleUpvoteClick = async (r: CampusReport) => {
    if (upvotedIds[r.id] || r.isDemo || r.status === 'Closed') return;
    setUpvotedIds((prev) => ({ ...prev, [r.id]: true }));
    try {
      await onUpvote(r.id);
    } catch {
      setUpvotedIds((prev) => ({ ...prev, [r.id]: false }));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-10">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1">NMIET Campus Transparency Hub</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
            Student, Faculty & Staff Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
            View campus announcements, track resolved infrastructure & academic issues, and check category trends.
            Sensitive reports are kept strictly private and never appear here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('submit')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors min-h-[44px]"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Submit New Report</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-300 bg-white text-navy-900 text-sm font-semibold rounded-xl hover:bg-slate-50 transition-colors min-h-[44px]"
          >
            <SearchCheck className="w-4 h-4" />
            <span>Track by ID</span>
          </button>
        </div>
      </div>

      {/* Private Signed-In User Submissions & Completed Reports */}
      {userProfile && (
        <section
          aria-label="My submitted and completed reports"
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-navy-900">
                My Reports & Completed Issues ({userProfile.displayName})
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Private submission index linked only to your account ({myEnrichedSubmissions.length} submitted ·{' '}
                {myCompletedCount} completed). Never visible to other students or staff.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">PRN {userProfile.prn}</span>
          </div>

          {myEnrichedSubmissions.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>You have not submitted any reports from this account yet.</span>
              <button
                type="button"
                onClick={() => onNavigate('submit')}
                className="text-blue-700 font-semibold hover:underline text-left sm:text-right"
              >
                Submit your first anonymous report
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {myEnrichedSubmissions.map((item) => (
                <div
                  key={item.trackingId}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-mono font-semibold text-navy-900">{item.trackingId}</span>
                      <StatusText status={item.status} />
                    </div>
                    <p className="text-sm font-semibold text-navy-900 leading-snug">{item.title}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {item.category}
                      {item.isSensitive ? ' · Confidential Queue' : ''}
                    </p>
                    {item.resolutionNotes && (
                      <p className="text-xs text-emerald-800 mt-2 leading-relaxed">{item.resolutionNotes}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('track', item.trackingId)}
                    className="text-xs font-semibold text-blue-700 hover:underline text-left"
                  >
                    Open Status & Follow-Up
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Category Statistics Strip */}
      <section aria-label="Category problem statistics">
        <h2 className="text-sm font-semibold text-navy-900 mb-3">Reports by Campus Category</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {ALL_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(active ? 'All' : cat)}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  active
                    ? 'bg-navy-900 text-white border-navy-900'
                    : 'bg-white text-navy-900 border-slate-200 hover:border-blue-400'
                }`}
              >
                <p className="text-xl font-bold tabular-nums">{categoryCounts[cat] || 0}</p>
                <p className={`text-xs mt-1 leading-snug ${active ? 'text-blue-100' : 'text-slate-600'}`}>{cat}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Content Split: Announcements + Resolved Sidebar vs Campus Issues List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left/Top: Public Campus Feed */}
        <section className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search issues by building, title, or Tracking ID..."
                aria-label="Search campus reports"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-navy-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              {[
                { id: 'all' as const, label: 'All' },
                { id: 'open' as const, label: 'Open' },
                { id: 'resolved' as const, label: 'Resolved' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
              <p className="text-base font-semibold text-navy-900">No matching public reports</p>
              <p className="text-sm text-slate-600 mt-1">
                Try clearing your category filter or submit a new campus issue.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((report) => (
                <article
                  key={report.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-slate-300 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-navy-900">{report.trackingId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{report.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{report.locationBuilding}</span>
                      {report.isDemo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-700 font-semibold">Demo Data</span>
                        </>
                      )}
                    </div>
                    <StatusText status={report.status} />
                  </div>

                  <h3 className="text-base font-semibold text-navy-900 leading-snug">{report.title}</h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    {report.aiSummary || report.description}
                  </p>

                  {report.resolutionNotes && (
                    <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <span className="font-semibold text-navy-900">Resolution Update: </span>
                      {report.resolutionNotes}
                    </div>
                  )}

                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-4">
                      <PriorityText priority={report.priority} />
                      <span className="text-slate-500">
                        Office: <strong className="text-navy-900 font-medium">{report.assignedDepartment || 'Pending'}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={upvotedIds[report.id] || report.isDemo || report.status === 'Closed'}
                        onClick={() => handleUpvoteClick(report)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-navy-900 font-semibold disabled:opacity-60 tabular-nums"
                        title={report.isDemo ? 'Demo records are read-only' : 'Confirm you also experience this issue'}
                      >
                        <ThumbsUp className="w-3.5 h-3.5 text-blue-700" />
                        <span>{report.upvotes} Affected</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('track', report.trackingId)}
                        className="text-blue-700 font-semibold hover:underline"
                      >
                        View Status
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Right: Announcements & Resolved Issues */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center gap-2 text-navy-900 mb-4">
              <Megaphone className="w-5 h-5 text-blue-700" />
              <h2 className="text-base font-semibold">Campus Announcements</h2>
            </div>
            <div className="space-y-4 divide-y divide-slate-100">
              {announcements.map((ann, idx) => (
                <div key={ann.id} className={idx > 0 ? 'pt-4' : ''}>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                    <span>{ann.department}</span>
                    {ann.isDemo && (
                      <>
                        <span>·</span>
                        <span className="text-blue-700 font-medium">Demo Notice</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-navy-900">{ann.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{ann.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex items-center gap-2 text-emerald-700 mb-4">
              <CheckCircle2 className="w-5 h-5" />
              <h2 className="text-base font-semibold text-navy-900">Recently Resolved Issues</h2>
            </div>
            <div className="space-y-3">
              {resolvedHighlights.map((item) => (
                <div key={item.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-mono text-slate-500">{item.trackingId}</p>
                  <p className="text-sm font-semibold text-navy-900 mt-0.5">{item.title}</p>
                  <p className="text-xs text-slate-600 mt-1">{item.resolutionNotes || 'Marked resolved.'}</p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

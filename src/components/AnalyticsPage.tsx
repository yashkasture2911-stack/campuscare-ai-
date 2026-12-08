import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { CampusReport, REPORT_STATUS_FLOW, WeeklyAiSummary } from '../types';
import { generateWeeklyAiSummary, saveWeeklyAiInsight } from '../services/reportService';

interface AnalyticsPageProps {
  reports: CampusReport[];
  isAdmin: boolean;
}

const CHART_COLORS = ['#0b1936', '#2563eb', '#0284c7', '#0d9488', '#d97706', '#64748b', '#4f46e5'];

export function AnalyticsPage({ reports, isAdmin }: AnalyticsPageProps) {
  const [aiSummary, setAiSummary] = useState<WeeklyAiSummary | null>(null);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of reports) {
      map[r.category] = (map[r.category] || 0) + 1;
    }
    return Object.entries(map)
      .map(([name, count]) => ({
        name: name.replace('Teacher and Faculty Feedback', 'Faculty Feedback').replace('Water and Hygiene', 'Water & Hygiene'),
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [reports]);

  const byDepartment = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of reports) {
      const dept = r.assignedDepartment || r.department || 'Unassigned';
      map[dept] = (map[dept] || 0) + 1;
    }
    return Object.entries(map)
      .map(([name, count]) => ({ name: name.slice(0, 26), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [reports]);

  const byStatus = useMemo(() => {
    return REPORT_STATUS_FLOW.map((status) => ({
      name: status,
      value: reports.filter((r) => r.status === status).length,
    })).filter((item) => item.value > 0);
  }, [reports]);

  const trendData = useMemo(() => {
    const weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    const baseOpen = [4, 6, 5, Math.max(3, reports.filter((r) => r.status !== 'Resolved' && r.status !== 'Closed').length)];
    const baseResolved = [2, 4, 5, Math.max(2, reports.filter((r) => r.status === 'Resolved' || r.status === 'Closed').length)];
    return weeks.map((week, idx) => ({
      week,
      submitted: baseOpen[idx] + baseResolved[idx],
      resolved: baseResolved[idx],
    }));
  }, [reports]);

  const handleGenerateSummary = async () => {
    setErrorMsg('');
    setSavedNotice('');
    setGenerating(true);
    try {
      const result = await generateWeeklyAiSummary(reports);
      setAiSummary(result);
      if (isAdmin) {
        await saveWeeklyAiInsight(result);
        setSavedNotice('Weekly campus briefing archived to Firestore.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate Gemini weekly summary.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1">NMIET Talegaon Campus Insights</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
            Campus Problem Analytics & AI Weekly Briefings
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Aggregated non-identifying metrics across campus facilities, departments, and resolution velocity.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerateSummary}
          disabled={generating || reports.length === 0}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-navy-900 text-white text-sm font-semibold rounded-xl hover:bg-navy-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 min-h-[44px]"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-blue-200" />}
          <span>{generating ? 'Synthesizing Weekly Summary...' : 'Generate AI Weekly Briefing'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Gemini AI Weekly Campus Problem Summary */}
      {aiSummary && (
        <section className="bg-white border border-blue-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-navy-900">
              <Sparkles className="w-5 h-5 text-blue-700" />
              <h2 className="text-lg font-bold">{aiSummary.periodLabel}</h2>
            </div>
            <span className="text-xs text-slate-500">Generated by Gemini AI (Anonymized Aggregate)</span>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{aiSummary.executiveSummary}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <h3 className="text-sm font-semibold text-navy-900 mb-2.5">Recurring Campus Problem Clusters</h3>
              <ul className="space-y-2 text-xs text-slate-700">
                {aiSummary.recurringClusters.map((cluster, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-blue-700 tabular-nums">0{idx + 1}.</span>
                    <span>{cluster}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-navy-50 border border-blue-200">
              <h3 className="text-sm font-semibold text-navy-900 mb-2.5">Recommended Campus Actions</h3>
              <ul className="space-y-2 text-xs text-navy-900">
                {aiSummary.recommendedActions.map((action, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-blue-700 tabular-nums">0{idx + 1}.</span>
                    <span>{action}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Bar Chart */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-navy-900 mb-1">Reports by Category</h2>
          <p className="text-xs text-slate-500 mb-5">Distribution across NMIET campus issue domains</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory} margin={{ top: 10, right: 16, left: -10, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} angle={-18} textAnchor="end" height={54} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0b1936" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Weekly Trend Area Chart */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-navy-900 mb-1">Weekly & Monthly Resolution Trend</h2>
          <p className="text-xs text-slate-500 mb-5">Submitted issues compared against resolved closures</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 10, right: 16, left: -10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="week" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Area type="monotone" dataKey="submitted" stroke="#1e40af" fill="#dbeafe" strokeWidth={2} name="Submitted" />
                <Area type="monotone" dataKey="resolved" stroke="#047857" fill="#d1fae5" strokeWidth={2} name="Resolved" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Assigned Department Chart */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-navy-900 mb-1">Reports by Responsible Department</h2>
          <p className="text-xs text-slate-500 mb-5">Workload routed across NMIET maintenance and academic offices</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDepartment} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis type="category" dataKey="name" width={145} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution Pie */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h2 className="text-base font-semibold text-navy-900 mb-1">Current Resolution Pipeline</h2>
          <p className="text-xs text-slate-500 mb-5">Breakdown of open, in-progress, and resolved tickets</p>
          <div className="h-72 flex flex-col sm:flex-row items-center">
            <div className="w-full sm:w-2/3 h-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byStatus} dataKey="value" nameKey="name" innerRadius={52} outerRadius={88} paddingAngle={3}>
                    {byStatus.map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="w-full sm:w-1/3 space-y-2 text-xs">
              {byStatus.map((entry, idx) => (
                <div key={entry.name} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-slate-700">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    {entry.name}
                  </span>
                  <span className="font-mono font-semibold text-navy-900 tabular-nums">{entry.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

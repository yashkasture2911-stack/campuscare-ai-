import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileSearch,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { AppPage, CampusReport } from '../types';

interface LandingPageProps {
  reports: CampusReport[];
  isAuthenticated: boolean;
  onNavigate: (page: AppPage) => void;
}

export function LandingPage({ reports, isAuthenticated, onNavigate }: LandingPageProps) {
  const totalCount = reports.length;
  const resolvedCount = reports.filter((r) => r.status === 'Resolved' || r.status === 'Closed').length;
  const activeCount = totalCount - resolvedCount;
  const categoriesCovered = 7;

  return (
    <div className="bg-slate-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-b from-navy-900 via-navy-900 to-navy-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-medium text-blue-200 tracking-wide mb-4">
                Nutan Maharashtra Institute of Engineering & Technology (NMIET), Talegaon · DTE Code 6310
              </p>
              <h1
                className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12] text-white mb-5"
                style={{ textWrap: 'balance' }}
              >
                Speak up for a safer, better engineering campus without exposing your identity.
              </h1>
              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl mb-8">
                CampusCare AI lets NMIET students, faculty, and non-teaching staff sign in with their College PRN
                to report infrastructure faults, academic concerns, hygiene issues, and sensitive welfare matters
                without exposing their PRN or identity on reports.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate(isAuthenticated ? 'roles' : 'login')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-white text-navy-900 font-semibold text-sm rounded-xl hover:bg-blue-50 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <span>{isAuthenticated ? 'Submit a Campus Report' : 'Sign In / Sign Up to Start'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('track')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-white/25 text-white font-medium text-sm rounded-xl hover:bg-white/10 transition-colors min-h-[44px] whitespace-nowrap"
                >
                  <FileSearch className="w-4 h-4" />
                  <span>Track Existing Report</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-2xl overflow-hidden border border-white/20 bg-white flex flex-col justify-between shadow-lg">
                <div className="p-2.5 sm:p-3 bg-white flex-1 flex items-center justify-center">
                  <img
                    src="/assets/aistudio/image_f2813788.png"
                    alt="PCET-NUTAN Nutan Maharashtra Institute of Engineering & Technology (NMIET) Campus, Talegaon Dabhade"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto object-contain rounded-xl"
                  />
                </div>
                <div className="bg-navy-950 px-5 py-4 border-t border-white/10">
                  <p className="text-sm font-semibold text-white">PRN-Verified Access · Zero Public Identity</p>
                  <p className="text-slate-200 text-xs mt-1 leading-relaxed">
                    College PRN login confirms campus membership while keeping your PRN, name, phone, and email
                    strictly off all public reports and dashboards.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column Campus Metrics Strip below Hero Split */}
          {isAuthenticated ? (
            <div className="mt-10 pt-8 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">{totalCount}</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Active & Demo Campus Reports</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">{resolvedCount}</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Issues Resolved & Closed</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">{activeCount}</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Currently In Review / Progress</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">{categoriesCovered}</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Campus Domains Covered</p>
              </div>
            </div>
          ) : (
            <div className="mt-10 pt-8 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">7</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Campus Problem Domains</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">36</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Structured Issue Categories</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">6</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Resolution Tracking Stages</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">Sign In</p>
                <p className="text-xs sm:text-sm text-blue-200 mt-1">Required for User & Completed Data</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 2: How CampusCare AI Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
            Structured campus resolution from intake to verification
          </h2>
          <p className="text-slate-600 mt-2.5 text-base leading-relaxed">
            Built for everyday classroom maintenance as well as confidential student and staff concerns—without
            creating bureaucratic friction.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="w-10 h-10 rounded-xl bg-navy-50 text-navy-900 flex items-center justify-center mb-4">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-navy-900">01. Anonymous Intake</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Choose Student, Teacher, or Non-teaching Staff. Department, year, and division remain optional—and are
              never required on sensitive reports. Receive a unique Tracking ID and private 6-digit PIN.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mb-4">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-navy-900">02. Gemini AI Triage</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Gemini categorizes issues, summarizes long reports, checks for open duplicates, suggests priority with
              clear reasoning, screens abusive text, and recommends the right NMIET office.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-4">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-semibold text-navy-900">03. Human Review & Tracking</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Track progress from Submitted to Closed using only your Tracking ID, send PIN-verified follow-ups,
              and rely on impartial human committees—never AI—for sensitive allegations.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Campus Spaces & Coverage Visual Grid */}
      <section className="bg-white border-y border-slate-200 py-14 md:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
                Every NMIET facility, lab, and academic concern in one place
              </h2>
              <p className="text-slate-600 mt-2 text-base">
                Beyond basic water complaints—covering lecture halls, laboratories, Wi-Fi, canteen hygiene, transport,
                teaching feedback, and student welfare.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-navy-900 whitespace-nowrap"
            >
              <span>Open Campus Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                <img
                  src="/src/assets/images/feature_smart_classroom_1796703486996.jpg"
                  alt="Engineering classroom with projector and desks"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Infrastructure · Academic Issues</p>
                <h3 className="text-base font-semibold text-navy-900 mt-1">
                  Classrooms, Projectors & Timetables
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Report broken fans, faulty projectors, damaged benches, lab scheduling clashes, and syllabus concerns.
                </p>
              </div>
            </article>

            <article className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                <img
                  src="/src/assets/images/feature_engineering_lab_1796703487126.jpg"
                  alt="Engineering laboratory workstations and equipment"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">IT & Labs · Staff Concerns</p>
                <h3 className="text-base font-semibold text-navy-900 mt-1">
                  Labs, Wi-Fi & Workplace Equipment
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Empower faculty and lab technicians to escalate network drops, power trips, and equipment repairs.
                </p>
              </div>
            </article>

            <article className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
              <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                <img
                  src="/src/assets/images/feature_campus_facilities_1796703487762.jpg"
                  alt="Campus drinking water hydration station and clean corridor"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Water & Hygiene · Canteen · Transport</p>
                <h3 className="text-base font-semibold text-navy-900 mt-1">
                  Drinking Water, Sanitation & Commute
                </h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Monitor water dispensers, washroom upkeep, canteen food safety, bus schedules, and campus safety.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Section 4: Honest Privacy & Role Commitment */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-16">
        <div className="bg-navy-900 text-white rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8">
            <div className="flex items-center gap-2.5 text-blue-200 text-sm font-medium mb-3">
              <ShieldCheck className="w-5 h-5" />
              <span>Honest Privacy & Impartial Governance</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Sensitive complaints stay isolated from public feeds and AI verdicts
            </h2>
            <p className="text-slate-200 text-sm sm:text-base mt-3 leading-relaxed max-w-2xl">
              Reports involving bullying, harassment, discrimination, or unfair treatment are stored in a separate
              restricted collection readable only by explicitly authorized NMIET administrators. AI assists with
              routing and summarization—never automated blame or judgment.
            </p>
          </div>
          <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
            <button
              type="button"
              onClick={() => onNavigate('submit')}
              className="w-full px-5 py-3 bg-white text-navy-900 font-semibold text-sm rounded-xl hover:bg-blue-50 transition-colors text-center"
            >
              Submit a Report Now
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="w-full px-5 py-3 border border-white/25 text-white font-medium text-sm rounded-xl hover:bg-white/10 transition-colors text-center"
            >
              Read Privacy Policy
            </button>
          </div>
        </div>

        {/* Footer links */}
        <footer className="mt-12 pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-navy-900">CampusCare AI</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5" />
              Nutan College of Engineering (NMIET), Talegaon Dabhade
            </span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigate('roles')} className="hover:text-navy-900">
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> Role Portal
              </span>
            </button>
            <button type="button" onClick={() => onNavigate('track')} className="hover:text-navy-900">
              Track ID
            </button>
            <button type="button" onClick={() => onNavigate('about')} className="hover:text-navy-900">
              Privacy & Data Use
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

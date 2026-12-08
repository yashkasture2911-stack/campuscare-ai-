import { ArrowRight, BookOpen, GraduationCap, Shield, Wrench } from 'lucide-react';
import { AppPage, UserRole } from '../types';

interface RoleSelectionPageProps {
  selectedRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  onNavigate: (page: AppPage) => void;
  isAdmin: boolean;
}

export function RoleSelectionPage({
  selectedRole,
  onSelectRole,
  onNavigate,
  isAdmin,
}: RoleSelectionPageProps) {
  const roles: Array<{
    id: UserRole;
    title: string;
    subtitle: string;
    examples: string;
    Icon: typeof GraduationCap;
  }> = [
    {
      id: 'student',
      title: 'Student',
      subtitle: 'NMIET FE, SE, TE & BE learners across all branches',
      examples: 'Classroom maintenance, drinking water, Wi-Fi, timetable clashes, teaching feedback, welfare & bullying concerns.',
      Icon: GraduationCap,
    },
    {
      id: 'teacher',
      title: 'Teacher / Faculty',
      subtitle: 'Professors, assistant professors, and visiting lecturers',
      examples: 'Smart board & projector faults, lab scheduling conflicts, classroom infrastructure, or confidential faculty concerns.',
      Icon: BookOpen,
    },
    {
      id: 'staff',
      title: 'Non-teaching Staff',
      subtitle: 'Lab assistants, library staff, office & facility personnel',
      examples: 'Workplace equipment issues, electrical safety, maintenance delays, sanitation supplies, and operational suggestions.',
      Icon: Wrench,
    },
  ];

  const handleChoose = (role: UserRole) => {
    onSelectRole(role);
    onNavigate('submit');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14">
      <div className="max-w-2xl mb-8">
        <p className="text-xs font-medium text-blue-700 mb-2">Role-Based Anonymous Intake</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 tracking-tight">
          Select your campus role at NMIET Talegaon
        </h1>
        <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed">
          Your role helps route the issue accurately without revealing your name, PRN, phone number, or email on any
          public campus report.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {roles.map(({ id, title, subtitle, examples, Icon }) => {
          const active = selectedRole === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleChoose(id)}
              className={`text-left bg-white rounded-2xl p-6 border transition-all flex flex-col justify-between min-h-[240px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                active
                  ? 'border-navy-900 ring-1 ring-navy-900 shadow-sm'
                  : 'border-slate-200 hover:border-blue-400 hover:shadow-sm'
              }`}
            >
              <div>
                <div className="w-11 h-11 rounded-xl bg-navy-50 text-navy-900 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-semibold text-navy-900">{title}</h2>
                <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">{examples}</p>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-semibold text-blue-700">
                <span>Report as {title}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Authorized Administrator Card */}
      <div className="mt-8 bg-navy-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-white/10 text-blue-200 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Authorized Administrator & Committee Console</h2>
            <p className="text-sm text-slate-200 mt-1 max-w-xl leading-relaxed">
              Verified NMIET administrators and Internal Complaints Committee reviewers can manage tickets, assign
              departments, review confidential reports, and export anonymized analytics.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className="px-5 py-3 bg-white text-navy-900 text-sm font-semibold rounded-xl hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
        >
          {isAdmin ? 'Open Admin Console' : 'Admin Sign-In'}
        </button>
      </div>
    </div>
  );
}

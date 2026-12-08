import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  ShieldAlert,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { ReportPriority, ReportStatus } from '../types';

export function StatusText({ status }: { status: ReportStatus }) {
  const config: Record<ReportStatus, { color: string; Icon: typeof Clock }> = {
    Submitted: { color: 'text-slate-700', Icon: Clock },
    'Under Review': { color: 'text-blue-700', Icon: Eye },
    Assigned: { color: 'text-indigo-700', Icon: UserCheck },
    'In Progress': { color: 'text-amber-700', Icon: Wrench },
    Resolved: { color: 'text-emerald-700', Icon: CheckCircle2 },
    Closed: { color: 'text-slate-600', Icon: Lock },
  };
  const { color, Icon } = config[status] || config.Submitted;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function PriorityText({ priority }: { priority: ReportPriority }) {
  const config: Record<ReportPriority, { color: string; Icon: typeof AlertCircle }> = {
    Low: { color: 'text-slate-600', Icon: Clock },
    Medium: { color: 'text-blue-700', Icon: AlertCircle },
    High: { color: 'text-amber-700', Icon: AlertCircle },
    Critical: { color: 'text-red-700', Icon: ShieldAlert },
  };
  const { color, Icon } = config[priority] || config.Medium;

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{priority} Priority</span>
    </span>
  );
}

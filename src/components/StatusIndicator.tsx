import { CheckCircle2, Clock, Sparkles, XCircle } from 'lucide-react';
import type { ApplicationStatus } from '../types/resumeai';

export function getStatusMeta(status: ApplicationStatus): {
  label: string;
  textClass: string;
  Icon: typeof CheckCircle2;
} {
  switch (status) {
    case 'shortlisted':
      return {
        label: 'Shortlisted',
        textClass: 'text-emerald-700',
        Icon: CheckCircle2,
      };
    case 'interview':
      return {
        label: 'Interview',
        textClass: 'text-violet-700',
        Icon: Sparkles,
      };
    case 'rejected':
      return {
        label: 'Rejected',
        textClass: 'text-rose-700',
        Icon: XCircle,
      };
    default:
      return {
        label: 'Under Review',
        textClass: 'text-amber-700',
        Icon: Clock,
      };
  }
}

export function StatusIndicator({ status }: { status: ApplicationStatus }) {
  const { label, textClass, Icon } = getStatusMeta(status);
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${textClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

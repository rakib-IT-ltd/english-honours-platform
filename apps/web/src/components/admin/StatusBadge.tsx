import { STATUS_LABELS } from '../../lib/adminRules';
import type { RevisionStatus } from '../../types/admin';

export function StatusBadge({ status }: { status: RevisionStatus }) {
  return (
    <span className={`admin-badge admin-badge-${status.toLowerCase()}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}

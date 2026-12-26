'use client';

import type { FlagEntityType, FlagReason } from '@gradagora/contracts';
import { Flag, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Select, Textarea } from '@/components/ui/input';
import { ApiClientError, useAuth } from '@/lib/auth-context';

const REASONS: Array<{ value: FlagReason; label: string }> = [
  { value: 'NDA_LEAK', label: 'NDA / Leaked Test Paper' },
  { value: 'ABUSIVE', label: 'Abusive Content' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'INACCURATE', label: 'Inaccurate Information' },
];

export function FlagModal({
  entityType,
  entityId,
  onClose,
  onSubmitted,
}: {
  entityType: FlagEntityType;
  entityId: string;
  onClose: () => void;
  onSubmitted?: () => void;
}) {
  const { apiFetch } = useAuth();
  const [reason, setReason] = useState<FlagReason>('SPAM');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await apiFetch('/flags', {
        method: 'POST',
        body: JSON.stringify({
          entityType,
          entityId,
          reason,
          details: details.trim() || undefined,
        }),
      });
      toast.success('Flag submitted to the Faculty/Admin moderation queue');
      onSubmitted?.();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? `${err.apiError.error}: ${err.apiError.message}`
          : 'Failed to submit flag',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Flag content"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200/80 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <h2 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
              Report {entityType === 'POST' ? 'Interview Post' : 'Comment'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <Select
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value as FlagReason)}
          >
            {REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>

          <Textarea
            label="Details (optional)"
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Provide context for moderators…"
          />

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={submitting}
              onClick={() => void handleSubmit()}
            >
              Submit Report
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

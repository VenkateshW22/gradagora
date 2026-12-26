'use client';

import type { FlagEntityType, FlagReason } from '@gradagora/contracts';
import { useState } from 'react';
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
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    setError(null);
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
      setSubmitted(true);
      onSubmitted?.();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? `${err.apiError.statusCode} ${err.apiError.error}: ${err.apiError.message}`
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-950">
            Report {entityType === 'POST' ? 'Interview Post' : 'Comment'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-500 hover:text-slate-800"
          >
            Close
          </button>
        </div>

        {submitted ? (
          <div className="mt-4 space-y-4">
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Flag submitted to the Faculty/Admin moderation queue.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg bg-slate-950 py-2 text-xs font-semibold text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {error}
              </p>
            )}
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Reason</span>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as FlagReason)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Details (optional)</span>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide context for moderators…"
                className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="rounded-md bg-red-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
              >
                {submitting ? 'Submitting…' : 'Submit Report'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

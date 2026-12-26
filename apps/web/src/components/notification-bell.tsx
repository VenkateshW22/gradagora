'use client';

import type { NotificationDto, NotificationListResponseDto } from '@gradagora/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';

export function NotificationBell() {
  const { user, apiFetch } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch<NotificationListResponseDto>('/notifications');
      setItems(res.data);
      setUnreadCount(res.unreadCount);
    } catch {
      // Non-blocking: notification bell degrades silently.
    }
  }, [user, apiFetch]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await apiFetch<{ data: NotificationDto }>(`/notifications/${id}/read`, {
        method: 'PATCH',
      });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(c - 1, 0));
    } catch {
      // ignore
    }
  };

  if (!user) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        aria-label="Notifications"
        className="relative inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <span>Alerts</span>
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-count"
            className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white"
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Notifications ({unreadCount} unread)
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              Close
            </button>
          </div>
          {items.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No notifications yet.
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    n.isRead
                      ? 'border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60'
                      : 'border-indigo-200 bg-indigo-50/60 dark:border-indigo-500/40 dark:bg-indigo-500/10'
                  }`}
                >
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{n.body}</p>
                  <div className="mt-2 flex items-center justify-between">
                    {n.actionUrl ? (
                      <Link
                        href={n.actionUrl}
                        onClick={() => {
                          if (!n.isRead) void handleMarkRead(n.id);
                          setOpen(false);
                        }}
                        className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        View Drive →
                      </Link>
                    ) : (
                      <span />
                    )}
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(n.id)}
                        className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

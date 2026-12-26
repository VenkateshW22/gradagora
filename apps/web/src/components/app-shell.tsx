'use client';

import {
  BookOpen,
  Briefcase,
  LogOut,
  Menu,
  PlusSquare,
  ScrollText,
  Settings,
  ShieldAlert,
  UserCircle,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { NotificationBell } from '@/components/notification-bell';
import { ThemeToggle } from '@/components/theme-toggle';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';
import { getAvatarTint, getInitials } from '@/lib/initials';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
}

export function AppShell({
  title,
  breadcrumb,
  children,
}: {
  title: string;
  breadcrumb?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const workspaceNav: NavItem[] = [
    { href: '/interviews', label: 'Interviews', icon: <BookOpen className="h-4 w-4" /> },
    { href: '/drives', label: 'Placement Drives', icon: <Briefcase className="h-4 w-4" /> },
    { href: '/profile', label: 'Profile', icon: <UserCircle className="h-4 w-4" /> },
  ];

  const governanceNav: NavItem[] = [];
  if (user && (user.role === 'FACULTY' || user.role === 'SUPER_ADMIN')) {
    governanceNav.push({
      href: '/moderation',
      label: 'Moderation Queue',
      icon: <ShieldAlert className="h-4 w-4" />,
    });
  }
  if (user && (user.role === 'CRC' || user.role === 'SUPER_ADMIN')) {
    governanceNav.push({
      href: '/crc/drives/new',
      label: 'New CRC Drive',
      icon: <PlusSquare className="h-4 w-4" />,
    });
  }
  if (user && user.role === 'SUPER_ADMIN') {
    governanceNav.push({
      href: '/admin',
      label: 'Admin Console',
      icon: <Settings className="h-4 w-4" />,
      exact: true,
    });
    governanceNav.push({
      href: '/admin/audit-logs',
      label: 'Audit Logs',
      icon: <ScrollText className="h-4 w-4" />,
    });
  }

  const isActive = (item: NavItem) => {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out cleanly');
    router.push('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-slate-200/80 px-5 dark:border-slate-800">
        <Link href="/" className="flex items-center" aria-label="GradAgora home">
          <img
            src="/brand/logo-wordmark-light.svg"
            alt="GradAgora"
            className="h-7 w-auto dark:hidden"
          />
          <img
            src="/brand/logo-wordmark-dark.svg"
            alt="GradAgora"
            className="hidden h-7 w-auto dark:block"
          />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Sidebar">
        <div>
          <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Workspace
          </p>
          <div className="space-y-0.5">
            {workspaceNav.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white',
                  )}
                >
                  {active && (
                    <span
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-indigo-600 dark:bg-indigo-400"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={cn(
                      active
                        ? 'text-indigo-600 dark:text-indigo-300'
                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300',
                    )}
                  >
                    {item.icon}
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>

        {governanceNav.length > 0 && (
          <div>
            <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Governance
            </p>
            <div className="space-y-0.5">
              {governanceNav.map((item) => {
                const active = isActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white',
                    )}
                  >
                    {active && (
                      <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-indigo-600 dark:bg-indigo-400"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={cn(
                        active
                          ? 'text-indigo-600 dark:text-indigo-300'
                          : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300',
                      )}
                    >
                      {item.icon}
                    </span>
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {user && (
        <div className="border-t border-slate-200/80 p-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5 rounded-lg border border-slate-200/70 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-xs font-semibold',
                getAvatarTint(user.fullName),
              )}
            >
              {getInitials(user.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {user.fullName}
              </p>
              <Badge variant="indigo" className="mt-0.5 px-1.5 py-0 text-[10px] font-mono">
                {user.role}
              </Badge>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200/80 bg-white lg:flex lg:flex-col dark:border-slate-800 dark:bg-slate-900">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex h-full w-64 flex-col border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-slate-950/85">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              {breadcrumb && (
                <>
                  <span className="hidden truncate text-slate-400 sm:inline dark:text-slate-500">
                    {breadcrumb}
                  </span>
                  <span className="hidden text-slate-300 sm:inline dark:text-slate-700">/</span>
                </>
              )}
              <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user && <NotificationBell />}
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

'use client';

import { UserRoleSchema, type UserRole } from '@gradagora/contracts';
import { BadgeCheck, ChevronDown, EyeOff, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError, useAuth } from '@/lib/auth-context';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';
const IS_DEV = process.env.NODE_ENV === 'development';
const ROLES = UserRoleSchema.options;

export default function LoginPage() {
  const router = useRouter();
  const { loginWithDevRole } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null);
  const [devOpen, setDevOpen] = useState(true);

  const handleDevLogin = async (role: UserRole) => {
    setError(null);
    setPendingRole(role);
    try {
      await loginWithDevRole(role);
      toast.success(`Signed in as ${role}`);
      router.push('/profile');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.apiError.error} (${err.apiError.statusCode}): ${err.apiError.message}`
          : 'Unable to sign in. Verify the API server is running.';
      setError(msg);
      toast.error(msg);
    } finally {
      setPendingRole(null);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Enterprise Brand Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-slate-950 p-12 text-slate-100 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:40px_40px] opacity-30"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3">
          <img src="/brand/logo-wordmark-dark.svg" alt="GradAgora" className="h-9 w-auto" />
        </div>

        <div className="relative max-w-md space-y-6">
          <h2 className="text-3xl font-bold tracking-tight text-white">
            Your university&apos;s trusted forum for placements and interview prep.
          </h2>
          <ul className="space-y-4 text-sm text-slate-300">
            <li className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium text-white">University SSO-Gated Access</p>
                <p className="text-xs text-slate-400">
                  Only verified university email domains can enter the closed campus network.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-300">
                <BadgeCheck className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium text-white">CRC-Verified Drives &amp; Eligibility</p>
                <p className="text-xs text-slate-400">
                  Automated CGPA, backlog, branch, and batch checks with instant eligible alerts.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-800 text-slate-200">
                <EyeOff className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium text-white">Accountable Anonymity</p>
                <p className="text-xs text-slate-400">
                  Share candid experiences anonymously with peers while Faculty retains accountability.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          GradAgora v1.1.0 · Closed-Network University Platform
        </p>
      </aside>

      {/* Right Sign-In Column */}
      <main className="relative flex flex-col items-center justify-center bg-slate-50 px-6 py-16 dark:bg-slate-950">
        <div className="absolute right-6 top-6">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-md space-y-6">
          <div className="flex flex-col items-center text-center lg:hidden">
            <img src="/logo.svg" alt="GradAgora" className="mb-3 h-12 w-12" />
          </div>

          <Card>
            <CardHeader className="space-y-1.5 text-center">
              <div className="mx-auto mb-1 hidden lg:block">
                <img src="/logo.svg" alt="GradAgora" className="h-12 w-12" />
              </div>
              <CardTitle className="text-xl font-bold tracking-tight">
                Sign in to GradAgora
              </CardTitle>
              <CardDescription>
                Use your approved university SSO account to continue.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              <a
                href={`${API_BASE_URL}/auth/sso/login`}
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500"
              >
                Sign in with University SSO
              </a>

              {IS_DEV && (
                <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <button
                    type="button"
                    onClick={() => setDevOpen((o) => !o)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-amber-900 dark:text-amber-200"
                  >
                    <span>Development Role Switcher</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${devOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {devOpen && (
                    <div className="border-t border-amber-200/70 px-3.5 py-3 dark:border-amber-500/20">
                      <p className="mb-2.5 text-[11px] text-amber-800/80 dark:text-amber-200/75">
                        NODE_ENV=development only — sign in as a seeded account.
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {ROLES.map((role) => (
                          <Button
                            key={role}
                            variant="outline"
                            size="sm"
                            loading={pendingRole === role}
                            disabled={pendingRole !== null && pendingRole !== role}
                            onClick={() => void handleDevLogin(role)}
                            className="font-mono text-[11px]"
                          >
                            {role}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

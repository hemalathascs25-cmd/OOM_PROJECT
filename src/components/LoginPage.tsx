import { useState, type FormEvent } from 'react';
import { CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { api } from '../api/client';
import type { User } from '../types';
import { PortalEmblem } from './PortalUi';

interface LoginPageProps {
  successMessage?: string | null;
  onClearSuccessMessage?: () => void;
  onLoginSuccess: (token: string, user: User) => void;
  onGoToRegister: () => void;
}

export function LoginPage({
  successMessage,
  onClearSuccessMessage,
  onLoginSuccess,
  onGoToRegister,
}: LoginPageProps) {
  const [loginRole, setLoginRole] = useState<'citizen' | 'officer'>('citizen');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleRoleSwitch(nextRole: 'citizen' | 'officer') {
    setLoginRole(nextRole);
    setError(null);
    setEmail('');
    setPassword('');
    onClearSuccessMessage?.();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    onClearSuccessMessage?.();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email address and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.login(trimmedEmail, password, loginRole);
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <PortalEmblem className="w-9 h-9 shrink-0" />
            <div>
              <span className="text-lg font-bold text-[#0F2942] block leading-tight">
                GovConnect India
              </span>
              <span className="text-xs text-slate-600 block">
                Unified Government Services & Interoperability Portal
              </span>
            </div>
          </div>
          <span className="text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded">
            Demo Portal
          </span>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {/* Role Selector Tabs */}
            <div
              role="tablist"
              aria-label="Login Role Selection"
              className="grid grid-cols-2 border-b border-slate-200 bg-slate-50"
            >
              <button
                type="button"
                role="tab"
                aria-selected={loginRole === 'citizen'}
                onClick={() => handleRoleSwitch('citizen')}
                className={`py-3 px-4 text-xs font-semibold transition-colors cursor-pointer border-b-2 ${
                  loginRole === 'citizen'
                    ? 'bg-white text-[#0F2942] border-[#0F2942]'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                Citizen Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginRole === 'officer'}
                onClick={() => handleRoleSwitch('officer')}
                className={`py-3 px-4 text-xs font-semibold transition-colors cursor-pointer border-b-2 ${
                  loginRole === 'officer'
                    ? 'bg-white text-[#0F2942] border-[#0F2942]'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                Department Officer Login
              </button>
            </div>

            <div className="p-7">
              <div className="flex items-center gap-2.5 mb-4">
                <PortalEmblem className="w-7 h-7 shrink-0" />
                <span className="text-sm font-semibold text-[#0F2942]">GovConnect India</span>
              </div>

              <h1 className="text-xl font-bold text-[#0F2942]">
                {loginRole === 'citizen' ? 'Welcome back' : 'Department Officer Sign In'}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {loginRole === 'citizen'
                  ? 'Sign in to access unified government services and track applications.'
                  : 'Sign in with your assigned department officer credentials.'}
              </p>

              {successMessage && loginRole === 'citizen' && (
                <div
                  role="status"
                  className="mt-4 flex items-start gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="signin-email"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    {loginRole === 'citizen' ? 'Email' : 'Official Email'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="signin-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={
                        loginRole === 'citizen'
                          ? 'citizen@govconnect.demo'
                          : 'officer@govconnect.demo'
                      }
                      className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2942] focus:border-[#0F2942]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signin-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="signin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2942] focus:border-[#0F2942]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#0F2942] hover:bg-[#173a5e] text-white text-sm font-medium py-2.5 px-4 rounded-md transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>

              {loginRole === 'citizen' ? (
                <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={onGoToRegister}
                    className="font-semibold text-[#0F2942] hover:text-teal-800 underline underline-offset-2 cursor-pointer"
                  >
                    Register
                  </button>
                </div>
              ) : (
                <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
                  Officer accounts are provisioned by department administration.
                </div>
              )}
            </div>
          </section>

          {/* Clearly Labeled Demonstration Accounts */}
          <section className="bg-white border border-slate-200 rounded-lg p-4 text-xs space-y-2.5">
            <div className="font-semibold text-[#0F2942]">
              Demonstration Accounts (Enter credentials above)
            </div>
            <div className="space-y-1.5 text-slate-600">
              {loginRole === 'citizen' ? (
                <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-0.5">
                  <div className="font-medium text-slate-800">Citizen Demo Account</div>
                  <div className="font-mono text-[11px]">
                    Email: citizen@govconnect.demo · Password: Citizen@123
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-0.5">
                    <div className="font-medium text-slate-800">
                      Officer Demo — Revenue Department
                    </div>
                    <div className="font-mono text-[11px]">
                      Email: officer@govconnect.demo · Password: Officer@123
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-0.5">
                    <div className="font-medium text-slate-800">
                      Additional Department Officers (Demo)
                    </div>
                    <div className="font-mono text-[11px]">
                      Education: education.officer@govconnect.in · Officer@123
                    </div>
                    <div className="font-mono text-[11px]">
                      Social Welfare: welfare.officer@govconnect.in · Officer@123
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

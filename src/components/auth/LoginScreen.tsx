import React, { useState } from 'react';
import { AlertTriangle, ArrowLeft, KeyRound, Loader2, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BrandMark } from '../common/BrandMark';

interface LoginScreenProps {
  onBack?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onBack }) => {
  const { authMode, bootstrapError, login, loginWithToken } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const productionMode = authMode?.mode === 'production';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (productionMode) {
        await loginWithToken(accessToken);
      } else {
        await login(email, password);
      }
    } catch (err: any) {
      setError(err?.message || 'Sign in failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const useDemoAccount = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(authMode?.demoPasswordHint || 'paypilot-demo');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#071426] font-sans text-white lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden border-r border-white/10 p-10 lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div className="hero-glow pointer-events-none absolute -left-24 top-1/3 h-[520px] w-[520px] rounded-full bg-[#0066FF]/10 blur-[130px]" />
        <div className="relative">
          <BrandMark inverted />
          <div className="mt-20 max-w-lg">
            <span className="section-kicker">Secure operator access</span>
            <h1 className="mt-5 text-5xl font-extrabold leading-[1.02] tracking-[-0.055em]">
              Govern every autonomous decision.
            </h1>
            <p className="mt-5 text-sm leading-relaxed text-[#EAF2FF]/55">
              Sign in to review agents, inspect deterministic policy decisions, authorize human approval requests, and follow every payment to the audit ledger.
            </p>
          </div>
        </div>

        <div className="relative grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10">
          {[
            { label: 'Policy engine', value: 'Authoritative' },
            { label: 'Payment rail', value: 'PayPal Sandbox' },
            { label: 'Audit trail', value: 'Hash-chained' },
            { label: 'AI role', value: 'Advisory only' }
          ].map(item => (
            <div key={item.label} className="bg-[#0B1F3A] p-4">
              <p className="text-[11px] font-semibold text-white">{item.value}</p>
              <p className="mt-1 text-[9px] font-mono uppercase tracking-[0.16em] text-[#EAF2FF]/35">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex min-h-screen items-center justify-center px-5 py-10 md:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <BrandMark inverted />
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-[#EAF2FF]/65 hover:bg-white/5 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Home
              </button>
            )}
          </div>

          <div className="rounded-[24px] border border-white/10 bg-[#0B1F3A] p-6 shadow-[0_32px_100px_rgba(0,0,0,0.38)] md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-[#0066FF] text-white shadow-[0_0_30px_rgba(0,102,255,0.32)]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h2 className="text-2xl font-bold tracking-[-0.035em] text-white">
                  {productionMode ? 'Production access' : 'Secure sign in'}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#EAF2FF]/50">
                  {productionMode
                    ? 'Enter a server-issued API bearer token. Anonymous access is disabled.'
                    : 'Choose an authorized demo account. The server enforces role-based permissions.'}
                </p>
              </div>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-[#EAF2FF]/65 hover:bg-white/5 hover:text-white lg:inline-flex"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Home
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {productionMode ? (
                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EAF2FF]/45">
                    API bearer token
                  </span>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8BB8FF]/55" />
                    <input
                      type="password"
                      value={accessToken}
                      onChange={e => setAccessToken(e.target.value)}
                      autoComplete="off"
                      placeholder="Paste PAYPILOT_API_TOKENS entry"
                      className="w-full rounded-xl border border-white/10 bg-[#071426] py-3 pl-9 pr-3 text-sm text-white placeholder:text-[#EAF2FF]/25 focus:border-[#0066FF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]/20"
                      required
                    />
                  </div>
                </label>
              ) : (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EAF2FF]/45">
                      Work email
                    </span>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8BB8FF]/55" />
                      <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        autoComplete="username"
                        placeholder="name@company.com"
                        className="w-full rounded-xl border border-white/10 bg-[#071426] py-3 pl-9 pr-3 text-sm text-white placeholder:text-[#EAF2FF]/25 focus:border-[#0066FF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]/20"
                        required
                      />
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EAF2FF]/45">
                      Password
                    </span>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8BB8FF]/55" />
                      <input
                        type="password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        autoComplete="current-password"
                        placeholder="Enter password"
                        className="w-full rounded-xl border border-white/10 bg-[#071426] py-3 pl-9 pr-3 text-sm text-white placeholder:text-[#EAF2FF]/25 focus:border-[#0066FF] focus:outline-none focus:ring-2 focus:ring-[#0066FF]/20"
                        required
                      />
                    </div>
                  </label>

                  {authMode?.demoPasswordHint && (
                    <p className="text-[11px] text-[#EAF2FF]/40">
                      Demo password:{' '}
                      <code className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[#8BB8FF]">
                        {authMode.demoPasswordHint}
                      </code>
                    </p>
                  )}
                </>
              )}

              {(error || bootstrapError) && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error || bootstrapError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !authMode}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0066FF] py-3 text-sm font-semibold text-white shadow-[0_10px_32px_rgba(0,102,255,0.26)] transition-all hover:bg-[#1A75FF] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {productionMode ? 'Connect to PayPilot' : 'Sign in securely'}
              </button>
            </form>

            {!productionMode && authMode?.demoAccounts?.length ? (
              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#EAF2FF]/35">
                  Demo accounts
                </div>
                <div className="space-y-1.5">
                  {authMode.demoAccounts.map(account => (
                    <button
                      key={account.email}
                      type="button"
                      onClick={() => useDemoAccount(account.email)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 text-left transition-colors hover:border-[#0066FF]/40 hover:bg-[#0066FF]/10"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <User className="h-3.5 w-3.5 shrink-0 text-[#8BB8FF]/55" />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-white">{account.name}</span>
                          <span className="block truncate text-[10px] text-[#EAF2FF]/35">{account.email}</span>
                        </span>
                      </span>
                      <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-wide text-[#8BB8FF]/70">
                        {account.role.replace(/_/g, ' ')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <p className="mt-5 text-center text-[10px] uppercase tracking-[0.14em] text-[#EAF2FF]/25">
            PayPal Sandbox only · No live payments are executed
          </p>
        </div>
      </section>
    </div>
  );
};

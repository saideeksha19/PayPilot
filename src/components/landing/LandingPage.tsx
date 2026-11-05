import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ShieldCheck, ChevronRight } from 'lucide-react';
import { BrandMark } from '../common/BrandMark';

interface LandingPageProps {
  isAuthenticated: boolean;
  onSignIn: () => void;
  onEnterDashboard: () => void;
}

const Reveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number }> = ({
  children,
  className = '',
  delay = 0
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -48px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`reveal ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

const securityChecks = [
  {
    icon: ShieldCheck,
    title: 'Agent Authentication',
    description:
      'Verifies agent identity, active status, and delegated authority before any spend is evaluated.'
  },
  {
    icon: ShieldCheck,
    title: 'Spending Limit',
    description:
      'Caps every transaction against the agent autonomous limit before approval can occur.'
  },
  {
    icon: ShieldCheck,
    title: 'Budget Validation',
    description:
      'Checks committed monthly spend against the remaining budget with server-side precision.'
  },
  {
    icon: ShieldCheck,
    title: 'Merchant Blacklist',
    description:
      'Blocks prohibited vendors deterministically, regardless of intent or AI advisory confidence.'
  },
  {
    icon: ShieldCheck,
    title: 'Category Restrictions',
    description:
      'Confines purchasing agents to their assigned categories and approved operating scope.'
  },
  {
    icon: ShieldCheck,
    title: 'Duplicate Detection',
    description:
      'Rejects replayed requests and duplicate purchase intents by payload and idempotency key.'
  },
  {
    icon: ShieldCheck,
    title: 'Velocity Limits',
    description:
      'Enforces per-hour request thresholds to stop burst spend and automated abuse.'
  },
  {
    icon: ShieldCheck,
    title: 'Emergency Kill Switch',
    description:
      'Freezes every autonomous payment instantly while preserving the complete audit trail.'
  }
];

const SecurityStepsHorizontal: React.FC = () => {
  return (
    <div className="security-marquee">
      <div className="security-marquee-track" style={{ animationDuration: '35s' }}>
        {securityChecks.map((check, index) => (
          <div
            key={check.title}
            className="security-marquee-card"
            style={{ flexBasis: '320px' }}
          >
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-moonlight text-electric transition-colors">
              <ShieldCheck className="h-[18px] w-[18px]" />
            </div>
            <h3 className="mt-4 text-[14px] font-bold tracking-[-0.01em] text-primary">{check.title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{check.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  isAuthenticated,
  onSignIn,
  onEnterDashboard
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navigate = (target: string) => {
    setMenuOpen(false);
    if (target.startsWith('#')) {
      const node = document.querySelector(target);
      node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    onEnterDashboard();
  };

  return (
    <div className="min-h-screen bg-porcelain text-primary font-sans">
      {/* Nav */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 border-b ${scrolled ? 'border-primary/[0.08] bg-porcelain/92 py-3 shadow-[0_10px_40px_rgba(20,43,69,0.06)] backdrop-blur-xl' : 'bg-transparent py-5 border-transparent'}`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 md:px-8">
          <a
            href="#home"
            onClick={event => {
              event.preventDefault();
              navigate('#home');
            }}
            className="shrink-0"
            aria-label="PayPilot home"
          >
            <BrandMark />
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
            {[
              { label: 'Product', target: '#product' },
              { label: 'Architecture', target: '#architecture' },
              { label: 'Security', target: '#security' },
              { label: 'Dashboard', target: 'dashboard' }
            ].map(item => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.target)}
                className="rounded-lg px-3.5 py-2 text-[12px] font-medium text-muted transition-colors hover:bg-moonlight/60 hover:text-primary"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-lg px-3.5 py-2 text-[12px] font-semibold text-muted transition-colors hover:text-primary"
            >
              {isAuthenticated ? 'Account' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={onEnterDashboard}
              className="group inline-flex items-center gap-1.5 rounded-lg bg-electric px-4 py-2.5 text-[12px] font-semibold text-white shadow-[0_10px_28px_rgba(57,120,246,0.28)] transition-all hover:-translate-y-0.5 hover:bg-electric/90 hover:shadow-[0_14px_36px_rgba(57,120,246,0.4)]"
            >
              Launch PayPilot
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen(open => !open)}
            className="grid h-10 w-10 place-items-center rounded-lg border border-primary/[0.12] bg-white text-primary lg:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? (
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>

          {menuOpen && (
            <div className="mx-4 mt-3 rounded-2xl border border-primary/[0.1] bg-white p-3 shadow-2xl lg:hidden">
              {[
                { label: 'Product', target: '#product' },
                { label: 'Architecture', target: '#architecture' },
                { label: 'Security', target: '#security' },
                { label: 'Dashboard', target: 'dashboard' }
              ].map(item => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.target)}
                  className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-muted:hover:bg-moonlight/60 hover:text-primary"
                >
                  {item.label}
                </button>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-primary/[0.08] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignIn();
                  }}
                  className="rounded-lg border border-primary/[0.08] px-3 py-2.5 text-xs font-semibold text-primary hover:bg-moonlight/50"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onEnterDashboard();
                  }}
                  className="rounded-lg bg-electric px-3 py-2.5 text-xs font-semibold text-white:hover:bg-electric/90"
                >
                  Launch PayPilot
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main>
        {/* Hero */}
        <section
          id="home"
          className="relative min-h-screen scroll-mt-24 overflow-hidden bg-gradient-to-b from-white via-porcelain to-moonlight pt-32 pb-20 md:pt-36 md:pb-28"
        >
          <div className="hero-ambient pointer-events-none absolute inset-0" />
          <div
            className="pointer-events-none absolute left-1/2 top-0 h-1/2 w-[80vw] -translate-x-1/2 rounded-full bg-electric/[0.04] blur-[108px]"
          />
          <div
            className="pointer-events-none absolute right-0 top-1/3 h-[32vw] w-1/3 bg-moonlight/50 blur-[90px]"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-white to-transparent" />

          <div className="relative mx-auto max-w-6xl px-5 md:px-8">
            <div className="mx-auto max-w-5xl text-center">
              <Reveal>
                <span className="section-kicker mx-auto mb-6">
                  Autonomous spend control
                </span>
              </Reveal>

              <Reveal delay={70}>
                <h1
                  className="hero-title text-[clamp(3.6rem,12.4vw,10rem)] font-extrabold leading-[0.86] tracking-[-0.09em] text-primary md:leading-[0.9]"
                >
                  PAYPILOT
                </h1>
              </Reveal>

              <Reveal delay={150}>
                <p
                  className="mx-auto mt-7 max-w-3xl text-balance text-lg font-semibold tracking-[-0.02em] text-primary md:text-xl md:leading-relaxed"
                >
                  Autonomous Purchasing. Deterministic Security. Trusted Payments.
                </p>
                <p
                  className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted md:text-[15px] md:leading-normal"
                >
                  Empowering AI-driven purchasing through intelligent advisory, deterministic security policies, human oversight, and secure PayPal payment execution.
                </p>
              </Reveal>

              <Reveal delay={230}>
                <div className="mt-9 sm:mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={() => navigate('#architecture')}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-xl border border-electric/25 bg-white/70 px-6 py-3.5 text-sm font-semibold text-primary transition-all hover:-translate-y-0.5 hover:border-electric/55 hover:bg-white sm:w-auto"
                  >
                    Explore the architecture
                    <ArrowRight className="h-4 w-4 text-electric transition-transform group-hover:translate-x-0.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onEnterDashboard}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-electric px-6 py-3.5 text-sm font-semibold text-white shadow-[0_14px_44px_rgba(57,120,246,0.28)] transition-all hover:-translate-y-0.5 hover:bg-electric/90 sm:w-auto"
                  >
                    Enter PayPilot Dashboard
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              </Reveal>

              <Reveal delay={310}>
                <div
                  className="mx-auto mt-14 grid max-w-3xl gap-px overflow-hidden rounded-2xl border border-primary/[0.08] bg-white/60 sm:grid-cols-3 backdrop-blur-sm"
                >
                  {[['Deterministic', 'Policy decisions'], ['Human-in-the-loop', 'Approval branch'], ['Auditable', 'Hash-chained evidence']].map(
                    ([name, label]) => (
                      <div key={label} className="bg-moonlight/40 px-4 py-4 backdrop-blur-sm">
                        <p className="text-[12px] font-semibold text-primary">{name}</p>
                        <p className="mt-1 text-[9px] font-mono uppercase tracking-[0.14em] text-muted">{label}</p>
                      </div>
                    )
                  )}
                </div>
              </Reveal>
            </div>
          </div>

          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce" aria-hidden="true">
            <ArrowDown className="h-5 w-5 text-electric/70" />
          </div>
        </section>

        {/* Product section */}
        <section id="product" className="scroll-mt-24 border-y border-primary/[0.06] bg-porcelain px-5 py-22 md:px-8 md:py-28">
          <div className="mx-auto max-w-7xl">
            <Reveal className="mx-auto max-w-4xl text-center">
              <span className="section-kicker">Product</span>
              <h2
                className="mt-4 text-[clamp(1.9rem,3.6vw,2.6rem)] font-extrabold tracking-[-0.035em] sm:text-4xl md:text-5xl"
              >
                Purchasing with guardrails built in
              </h2>
              <p
                className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-[15px]"
              >
                Agents propose. The control plane decides. Humans approve when the rules require it. PayPal Sandbox executes only what is confirmed.
              </p>
            </Reveal>

            <Reveal delay={90}>
              <div className="mt-12 md:mt-14 grid gap-5 md:gap-6 md:grid-cols-2 lg:grid-cols-3">
                {securityChecks.map((check, index) => (
                  <div
                    key={check.title}
                    className="group rounded-2xl border border-primary/[0.06] bg-white p-6 shadow-[0_6px_18px_rgba(20,43,69,0.03)] transition-all duration-300 hover:-translate-y-0.5 hover:border-electric/35 hover:shadow-[0_20px_50px_rgba(20,43,69,0.10)] md:p-7 lg:p-8"
                  >
                    <span className="block font-semibold text-[14px] tracking-tight text-primary">{check.title}</span>
                    <p className="mt-2 text-[13px] leading-relaxed text-muted md:text-[14px]">
                      {check.description}
                    </p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* Architecture video section */}
        <section id="architecture" className="scroll-mt-24 border-t border-primary/[0.06] bg-white overflow-hidden">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            {/* Architecture heading and description before video */}
            <div className="mx-auto max-w-4xl text-center mb-24 md:mb-32">
              <span className="section-kicker">Architecture</span>
              <h2
                className="mt-4 text-[clamp(1.9rem,3.6vw,2.6rem)] font-extrabold tracking-[-0.035em] sm:text-4xl md:text-5xl"
              >
                The control plane, in motion
              </h2>
              <p
                className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-[15px]"
              >
                From autonomous purchase intent to verified PayPal Sandbox capture — every step is controlled, monitored, and auditable.
              </p>
            </div>

            {/* Architecture video section - edge-to-edge fullscreen with object-fit contain */}
            <div className="architecture-video-section relative w-full h-full min-h-[100svh] overflow-hidden bg-[#071426]">
              <video
                className="video-full absolute w-full h-full object-contain object-center"
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
              >
                <source src="/paypilot-architecture.mp4" type="video/mp4" />
              </video>
            </div>
          </div>
        </section>

        {/* Quote section */}
        <section className="relative bg-midnight overflow-hidden px-5 py-28 md:px-8 md:py-36">
          <div className="hero-ambient pointer-events-none absolute inset-0 opacity-30" />
          <div
            className="pointer-events-none absolute left-1/2 top-1/4 h-[14vw] w-[40vw] -translate-x-1/2 rounded-full bg-electric/10 blur-[120px]"
          />

          <div className="relative mx-auto max-w-6xl px-5 md:px-8">
            <Reveal delay={120} className="mx-auto max-w-4xl text-center">
              <blockquote
                className="quote-text text-balance text-[clamp(1.25rem,2.6vw,2rem)] font-semibold leading-snug tracking-[-0.035em] text-white sm:text-3xl md:text-4xl"
              >
                Autonomy should accelerate decisions, not eliminate accountability.
              </blockquote>
              <p
                className="mx-auto mt-6 sm:mt-10 flex items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-deepmoon"
              >
                <span className="h-px w-8 bg-electric/50" />
                PayPilot — AI-powered purchasing with security at its core.
                <span className="h-px w-8 bg-electric/50" />
              </p>
            </Reveal>
          </div>
        </section>

        {/* Security section: horizontal continuous carousel */}
        <section id="security" className="scroll-mt-24 border-t border-primary/[0.06] bg-moonlight py-24 md:py-32">
          <div className="mx-auto max-w-7xl px-5 md:px-8">
            <Reveal className="max-w-3xl">
              <span className="section-kicker">Eight deterministic controls</span>
              <h2
                className="mt-4 text-[clamp(2rem,4.2vw,2.9rem)] font-extrabold tracking-[-0.04em] sm:text-4xl md:text-5xl"
              >
                Security Is Not an Afterthought
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
                Every purchase passes through the same server-side checks. No agent, prompt, or AI recommendation can bypass the control plane.
              </p>
            </Reveal>

            <Reveal delay={90}>
              <SecurityStepsHorizontal />
            </Reveal>

            <Reveal delay={120}>
              <div
                className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-primary/[0.06] bg-white/70 px-5 py-4 text-[10px] font-mono uppercase tracking-[0.14em] text-muted backdrop-blur-sm"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-electric" /> Enforced server-side
                </span>
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-electric" /> Evaluated before payment
                </span>
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-electric" /> Recorded in the audit ledger
                </span>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Dashboard CTA */}
        <section id="dashboard" className="scroll-mt-24 border-t border-primary/[0.06] bg-white px-5 py-24 md:px-8 md:py-32">
          <Reveal className="mx-auto max-w-6xl">
            <div
              className="relative overflow-hidden rounded-[30px] border border-electric/25 bg-moonlight px-6 py-12 text-center md:px-12 md:py-16 shadow-[0_24px_80px_rgba(20,43,69,0.12)]"
            >
              <div
                className="pointer-events-none absolute -left-24 top-1/2 h-72 w-72 -translate-y-1/2 rounded-full bg-electric/15 blur-3xl"
              />
              <div
                className="pointer-events-none absolute -right-24 top-1/2 h-72 w-72 -translate-y-1/2 rounded-full bg-electric/10 blur-3xl"
              />
              <div className="relative">
                <span className="section-kicker">The control plane</span>
                <h2
                  className="mx-auto mt-4 max-w-3xl text-balance text-[clamp(1.9rem,3.6vw,2.6rem)] font-extrabold tracking-[-0.04em] sm:text-4xl md:text-5xl"
                >
                  Enter PayPilot Dashboard
                </h2>
                <p
                  className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-muted md:text-base"
                >
                  Review agents, approvals, transactions, policies, attack simulations, and the audit ledger from one governed workspace.
                </p>
                <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={onEnterDashboard}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-xl bg-electric px-7 py-3.5 text-sm font-semibold text-white shadow-[0_14px_44px_rgba(57,120,246,0.28)] transition-all hover:-translate-y-0.5 hover:bg-electric/90 sm:w-auto"
                  >
                    Enter PayPilot Dashboard
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </button>
                  {!isAuthenticated && (
                    <span className="text-[11px] text-muted">Secure sign-in required</span>
                  )}
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer
        className="border-t border-primary/[0.06] bg-moonlight px-5 py-10 md:px-8"
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <a
            href="#home"
            onClick={event => {
              event.preventDefault();
              navigate('#home');
            }}
            aria-label="Back to top"
          >
            <BrandMark />
          </a>
          <p
            className="text-center text-[10px] font-medium uppercase tracking-[0.16em] text-muted"
          >
            © {new Date().getFullYear()} PayPilot · PayPal Sandbox only · Deterministic by design
          </p>
        </div>
      </footer>
    </div>
  );
};
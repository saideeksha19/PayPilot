import crypto from 'crypto';

export type UserRole =
  | 'CHIEF_FINANCIAL_OFFICER'
  | 'FINANCE_CONTROLLER'
  | 'FINANCE_ANALYST'
  | 'AUDITOR'
  | 'SUPER_ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type AuthMode = 'demo' | 'production';

interface DemoUser extends AuthUser {
  password: string;
}

interface SessionPayload extends AuthUser {
  iat: number;
  exp: number;
  mode: AuthMode;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

const ALL_ROLES: UserRole[] = [
  'CHIEF_FINANCIAL_OFFICER',
  'FINANCE_CONTROLLER',
  'FINANCE_ANALYST',
  'AUDITOR',
  'SUPER_ADMIN'
];

const POLICY_EDIT_ROLES: UserRole[] = [
  'CHIEF_FINANCIAL_OFFICER',
  'FINANCE_CONTROLLER',
  'SUPER_ADMIN'
];

const APPROVER_ROLES: UserRole[] = [
  'CHIEF_FINANCIAL_OFFICER',
  'FINANCE_CONTROLLER',
  'SUPER_ADMIN'
];

const EXECUTIVE_ROLES: UserRole[] = [
  'CHIEF_FINANCIAL_OFFICER',
  'SUPER_ADMIN'
];

export class AuthService {
  public readonly mode: AuthMode;
  private readonly secret: string;
  private readonly demoUsers: DemoUser[];
  private readonly staticTokens: Map<string, AuthUser>;
  private readonly failedLogins: Map<string, { count: number; resetAt: number }> = new Map();

  constructor() {
    const configuredMode = (process.env.PAYPILOT_AUTH_MODE || '').toLowerCase();
    const production = configuredMode === 'production' || process.env.NODE_ENV === 'production';
    this.mode = production ? 'production' : 'demo';

    this.secret = process.env.PAYPILOT_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
    this.demoUsers = this.buildDemoUsers();
    this.staticTokens = this.buildStaticTokens();

    if (this.mode === 'demo') {
      console.warn('PayPilot auth is running in explicit DEMO mode. Do not expose this server as production.');
    }

    if (this.mode === 'production' && this.staticTokens.size === 0 && !process.env.PAYPILOT_SESSION_SECRET) {
      console.warn(
        'PayPilot production auth has no PAYPILOT_API_TOKENS or PAYPILOT_SESSION_SECRET. ' +
        'All authenticated API calls will be rejected until credentials are configured.'
      );
    }
  }

  public getModeInfo() {
    return {
      mode: this.mode,
      loginEnabled: this.mode === 'demo',
      demoPasswordHint: this.mode === 'demo'
        ? (process.env.PAYPILOT_DEMO_PASSWORD || 'paypilot-demo')
        : undefined,
      demoAccounts: this.mode === 'demo'
        ? this.demoUsers.map(u => ({
            name: u.name,
            email: u.email,
            role: u.role,
            hint: 'Click to fill demo credentials'
          }))
        : []
    };
  }

  public login(email: string, password: string, ip: string): { token: string; user: AuthUser } | null {
    if (this.mode !== 'demo') return null;

    const throttleKey = ip || 'unknown';
    const throttle = this.failedLogins.get(throttleKey);
    if (throttle && throttle.resetAt > Date.now() && throttle.count >= 5) {
      return null;
    }

    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = this.demoUsers.find(u => u.email.toLowerCase() === normalizedEmail);
    const expected = user?.password || '';
    const provided = String(password || '');

    if (!user || !safeEqual(provided, expected)) {
      const current = throttle && throttle.resetAt > Date.now()
        ? throttle
        : { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
      current.count += 1;
      this.failedLogins.set(throttleKey, current);
      return null;
    }

    this.failedLogins.delete(throttleKey);
    const token = this.issueToken(user);
    return { token, user: toPublicUser(user) };
  }

  public authenticate(token: string | undefined | null): AuthUser | null {
    if (!token) return null;

    const staticUser = this.staticTokens.get(token);
    if (staticUser) return { ...staticUser };

    const [payloadPart, signaturePart] = token.split('.');
    if (!payloadPart || !signaturePart) return null;

    const expectedSignature = this.sign(payloadPart);
    if (!safeEqual(signaturePart, expectedSignature)) return null;

    try {
      const payload = JSON.parse(
        Buffer.from(payloadPart, 'base64url').toString('utf8')
      ) as SessionPayload;

      if (!payload.exp || payload.exp < Date.now()) return null;
      if (payload.mode !== this.mode) return null;
      if (!ALL_ROLES.includes(payload.role)) return null;

      return {
        id: payload.id,
        name: payload.name,
        email: payload.email,
        role: payload.role
      };
    } catch {
      return null;
    }
  }

  public canRead(user: AuthUser): boolean {
    return ALL_ROLES.includes(user.role);
  }

  public canRequestPurchase(user: AuthUser): boolean {
    return ALL_ROLES.includes(user.role);
  }

  public canEditPolicy(user: AuthUser): boolean {
    return POLICY_EDIT_ROLES.includes(user.role);
  }

  public canApprove(user: AuthUser): boolean {
    return APPROVER_ROLES.includes(user.role);
  }

  public canManageKillSwitch(user: AuthUser): boolean {
    return EXECUTIVE_ROLES.includes(user.role);
  }

  public canManageAgents(user: AuthUser): boolean {
    return APPROVER_ROLES.includes(user.role);
  }

  private buildDemoUsers(): DemoUser[] {
    const password = process.env.PAYPILOT_DEMO_PASSWORD || 'paypilot-demo';
    return [
      {
        id: 'usr_cfo_demo',
        name: 'Elena Rostova',
        email: 'elena.rostova@paypilot.demo',
        role: 'CHIEF_FINANCIAL_OFFICER',
        password
      },
      {
        id: 'usr_controller_demo',
        name: 'Marcus Chen',
        email: 'marcus.chen@paypilot.demo',
        role: 'FINANCE_CONTROLLER',
        password
      },
      {
        id: 'usr_analyst_demo',
        name: 'Priya Patel',
        email: 'priya.patel@paypilot.demo',
        role: 'FINANCE_ANALYST',
        password
      },
      {
        id: 'usr_auditor_demo',
        name: 'Sam Okafor',
        email: 'sam.okafor@paypilot.demo',
        role: 'AUDITOR',
        password
      }
    ];
  }

  private buildStaticTokens(): Map<string, AuthUser> {
    const tokens = new Map<string, AuthUser>();
    const raw = process.env.PAYPILOT_API_TOKENS;
    if (!raw) return tokens;

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return tokens;

      for (const entry of parsed) {
        if (!entry || typeof entry.token !== 'string' || entry.token.length < 16) continue;
        if (!ALL_ROLES.includes(entry.role)) continue;
        tokens.set(entry.token, {
          id: String(entry.id || `usr_${tokens.size + 1}`),
          name: String(entry.name || 'API User'),
          email: String(entry.email || ''),
          role: entry.role
        });
      }
    } catch (err) {
      console.error('PAYPILOT_API_TOKENS must be valid JSON. No static API tokens loaded.');
    }

    return tokens;
  }

  private issueToken(user: AuthUser): string {
    const now = Date.now();
    const payload: SessionPayload = {
      ...user,
      iat: now,
      exp: now + SESSION_TTL_MS,
      mode: this.mode
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    return `${encoded}.${this.sign(encoded)}`;
  }

  private sign(payloadPart: string): string {
    return crypto
      .createHmac('sha256', this.secret)
      .update(payloadPart)
      .digest('base64url');
  }
}

function toPublicUser(user: AuthUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(String(a));
  const bufferB = Buffer.from(String(b));
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

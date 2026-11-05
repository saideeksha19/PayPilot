import { AuthService } from '../auth';

let testsPassed = 0;
let testsFailed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    testsPassed++;
  } else {
    console.error(`  ✗ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
    testsFailed++;
  }
}

function runAuthTestSuite() {
  console.log('====================================================');
  console.log(' PayPilot Authentication & RBAC Tests');
  console.log('====================================================\n');

  console.log('Test Suite 1: Production Static Token Authentication');
  {
    const originalMode = process.env.PAYPILOT_AUTH_MODE;
    const originalTokens = process.env.PAYPILOT_API_TOKENS;
    const originalSecret = process.env.PAYPILOT_SESSION_SECRET;
    const originalNodeEnv = process.env.NODE_ENV;

    try {
      process.env.PAYPILOT_AUTH_MODE = 'production';
      delete process.env.NODE_ENV;
      process.env.PAYPILOT_SESSION_SECRET = 'test-session-secret-with-sufficient-entropy';
      process.env.PAYPILOT_API_TOKENS = JSON.stringify([
        {
          id: 'usr_prod_cfo',
          name: 'Production CFO',
          email: 'cfo@example.com',
          role: 'CHIEF_FINANCIAL_OFFICER',
          token: 'prod-token-abcdefghijklmnopqrstuvwxyz-123456'
        }
      ]);

      const auth = new AuthService();
      assert(auth.mode === 'production', 'Production auth mode is selected explicitly');
      assert(auth.getModeInfo().loginEnabled === false, 'Password login is disabled in production');
      assert(auth.login('cfo@example.com', 'anything', '127.0.0.1') === null, 'Password login returns null in production');

      const user = auth.authenticate('prod-token-abcdefghijklmnopqrstuvwxyz-123456');
      assert(!!user && user.role === 'CHIEF_FINANCIAL_OFFICER', 'Valid static production token authenticates');
      assert(!!user && auth.canEditPolicy(user), 'Production CFO can edit policies');
      assert(!!user && auth.canManageKillSwitch(user), 'Production CFO can manage kill switch');
      assert(auth.authenticate('invalid-token') === null, 'Invalid production token is rejected');
    } finally {
      restoreEnv('PAYPILOT_AUTH_MODE', originalMode);
      restoreEnv('PAYPILOT_API_TOKENS', originalTokens);
      restoreEnv('PAYPILOT_SESSION_SECRET', originalSecret);
      restoreEnv('NODE_ENV', originalNodeEnv);
    }
  }

  console.log('\nTest Suite 2: Demo Sessions & Role Boundaries');
  {
    const originalMode = process.env.PAYPILOT_AUTH_MODE;
    const originalPassword = process.env.PAYPILOT_DEMO_PASSWORD;
    const originalNodeEnv = process.env.NODE_ENV;

    try {
      process.env.PAYPILOT_AUTH_MODE = 'demo';
      process.env.PAYPILOT_DEMO_PASSWORD = 'unit-test-password';
      delete process.env.NODE_ENV;

      const auth = new AuthService();
      assert(auth.mode === 'demo', 'Demo auth mode is selected');
      assert(auth.getModeInfo().loginEnabled === true, 'Password login is enabled in demo mode');
      assert(auth.getModeInfo().demoAccounts.length >= 3, 'Demo accounts are exposed for the login UI');

      const cfo = auth.login('elena.rostova@paypilot.demo', 'unit-test-password', '127.0.0.1');
      assert(!!cfo?.token, 'Demo CFO login issues a session token');
      const cfoUser = auth.authenticate(cfo?.token);
      assert(!!cfoUser && cfoUser.role === 'CHIEF_FINANCIAL_OFFICER', 'Demo CFO session authenticates');
      assert(!!cfoUser && auth.canApprove(cfoUser), 'Demo CFO can approve purchases');

      const analyst = auth.login('priya.patel@paypilot.demo', 'unit-test-password', '127.0.0.1');
      const analystUser = auth.authenticate(analyst?.token);
      assert(!!analystUser && analystUser.role === 'FINANCE_ANALYST', 'Demo analyst session authenticates');
      assert(!!analystUser && auth.canRequestPurchase(analystUser), 'Analyst can request purchases');
      assert(!!analystUser && !auth.canEditPolicy(analystUser), 'Analyst cannot edit policies');
      assert(!!analystUser && !auth.canApprove(analystUser), 'Analyst cannot approve purchases');
      assert(!!analystUser && !auth.canManageKillSwitch(analystUser), 'Analyst cannot manage kill switch');

      const wrongPassword = auth.login('elena.rostova@paypilot.demo', 'wrong', '127.0.0.1');
      assert(wrongPassword === null, 'Wrong demo password is rejected');
    } finally {
      restoreEnv('PAYPILOT_AUTH_MODE', originalMode);
      restoreEnv('PAYPILOT_DEMO_PASSWORD', originalPassword);
      restoreEnv('NODE_ENV', originalNodeEnv);
    }
  }

  console.log('\n====================================================');
  console.log(` Auth Test Execution Complete: ${testsPassed} passed, ${testsFailed} failed`);
  console.log('====================================================\n');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}

runAuthTestSuite();

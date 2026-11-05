import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';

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

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Could not allocate a port'));
        return;
      }
      const port = address.port;
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

async function waitForHealth(baseUrl: string, timeoutMs = 30000): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // Server still starting.
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('PayPilot server did not become healthy in time');
}

async function runHttpIntegrationSuite() {
  console.log('====================================================');
  console.log(' PayPilot HTTP Integration Tests');
  console.log('====================================================\n');

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const dbPath = path.join(os.tmpdir(), `paypilot-http-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  const serverEntry = path.resolve(process.cwd(), 'server.ts');
  const tsxCli = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
  let child: ChildProcess | null = null;
  let serverOutput = '';

  const api = async (
    apiPath: string,
    options: { method?: string; token?: string; body?: any } = {}
  ): Promise<{ status: number; data: any }> => {
    const headers: Record<string, string> = {};
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    const response = await fetch(`${baseUrl}${apiPath}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    const text = await response.text();
    let data: any = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
    }
    return { status: response.status, data };
  };

  try {
    child = spawn(process.execPath, [tsxCli, serverEntry], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: String(port),
        PAYPILOT_DB_PATH: dbPath,
        PAYPILOT_AUTH_MODE: 'demo',
        PAYPILOT_DEMO_PASSWORD: 'test-demo',
        PAYPILOT_DISABLE_VITE: '1'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    child.stdout?.on('data', chunk => {
      serverOutput += chunk.toString();
    });
    child.stderr?.on('data', chunk => {
      serverOutput += chunk.toString();
    });

    await waitForHealth(baseUrl);

    console.log('Test Suite 1: Authentication & Role Enforcement');
    {
      const anonymous = await api('/api/agents');
      assert(anonymous.status === 401, 'Anonymous read is rejected with 401');

      const badLogin = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'elena.rostova@paypilot.demo', password: 'wrong-password' }
      });
      assert(badLogin.status === 401, 'Wrong password is rejected with 401');

      const analystLogin = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'priya.patel@paypilot.demo', password: 'test-demo' }
      });
      assert(analystLogin.status === 200 && !!analystLogin.data?.token, 'Analyst can sign in');
      const analystToken = analystLogin.data?.token as string;

      const analystPolicy = await api('/api/policies', {
        method: 'POST',
        token: analystToken,
        body: { name: 'Analyst forbidden policy' }
      });
      assert(analystPolicy.status === 403, 'Analyst policy creation is rejected with 403');

      const analystKillSwitch = await api('/api/kill-switch', {
        method: 'POST',
        token: analystToken,
        body: { enabled: true }
      });
      assert(analystKillSwitch.status === 403, 'Analyst kill-switch toggle is rejected with 403');

      const cfoLogin = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'elena.rostova@paypilot.demo', password: 'test-demo' }
      });
      assert(cfoLogin.status === 200 && !!cfoLogin.data?.token, 'CFO can sign in');
      const cfoToken = cfoLogin.data?.token as string;

      const cfoPolicy = await api('/api/policies', {
        method: 'POST',
        token: cfoToken,
        body: {
          name: 'HTTP Integration Policy',
          category: 'Software & SaaS',
          maxPerTransaction: 300,
          monthlyBudgetLimit: 3000,
          autonomousThreshold: 100
        }
      });
      assert(cfoPolicy.status === 200, 'CFO policy creation succeeds');

      const riskPatch = await api('/api/risk-settings', {
        method: 'PATCH',
        token: cfoToken,
        body: { velocityLimitPerHour: 7 }
      });
      assert(riskPatch.status === 200 && riskPatch.data?.riskSettings?.velocityLimitPerHour === 7, 'CFO can persist risk settings');

      console.log('\nTest Suite 2: Approval Replay & Settlement Truthfulness');
      const agentsBefore = await api('/api/agents', { token: cfoToken });
      const secopsBefore = agentsBefore.data.agents.find((a: any) => a.id === 'agent_secops_04');
      const spentBefore = Number(secopsBefore.monthlySpent);

      const purchase = await api('/api/purchases/request', {
        method: 'POST',
        token: cfoToken,
        body: {
          agentId: 'agent_secops_04',
          vendor: 'Snyk Security',
          amount: 1800,
          currency: 'USD',
          category: 'Security & Compliance',
          rationale: 'HTTP integration approval replay test'
        }
      });
      assert(purchase.status === 200, 'Human-approval purchase request is accepted');
      assert(purchase.data?.decision === 'REQUIRES_HUMAN_APPROVAL', 'Purchase is routed to human approval');
      const approvalId = purchase.data?.approvalRequest?.id;
      assert(typeof approvalId === 'string', 'Approval request ID returned');

      const approval = await api(`/api/approvals/${approvalId}/decision`, {
        method: 'POST',
        token: cfoToken,
        body: { decision: 'APPROVED', notes: 'First and only decision' }
      });
      assert(approval.status === 200, 'First approval succeeds');
      assert(approval.data?.settlement?.settled === false, 'Unconfigured PayPal reports not settled');
      assert(approval.data?.result?.transaction?.status === 'APPROVED_NOT_SETTLED', 'Approved transaction is not marked COMPLETED without capture');
      assert(approval.data?.result?.transaction?.paymentState === 'APPROVED', 'Approved transaction payment state is APPROVED');

      const agentsAfter = await api('/api/agents', { token: cfoToken });
      const secopsAfter = agentsAfter.data.agents.find((a: any) => a.id === 'agent_secops_04');
      assert(Math.abs(Number(secopsAfter.monthlySpent) - (spentBefore + 1800)) < 0.001, 'Agent spend incremented exactly once');

      const replay = await api(`/api/approvals/${approvalId}/decision`, {
        method: 'POST',
        token: cfoToken,
        body: { decision: 'APPROVED', notes: 'Duplicate attempt' }
      });
      assert(replay.status === 409, 'Duplicate approval is rejected with 409');
      assert(replay.data?.error === 'APPROVAL_ALREADY_RESOLVED', 'Duplicate approval error code is precise');

      const agentsAfterReplay = await api('/api/agents', { token: cfoToken });
      const secopsAfterReplay = agentsAfterReplay.data.agents.find((a: any) => a.id === 'agent_secops_04');
      assert(Math.abs(Number(secopsAfterReplay.monthlySpent) - Number(secopsAfter.monthlySpent)) < 0.001, 'Duplicate approval does not change spend');

      console.log('\nTest Suite 3: Payload-Bound Idempotency Over HTTP');
      const idemKey = `http-idem-${Date.now()}`;
      const idemBody = {
        agentId: 'agent_devops_01',
        vendor: 'AWS Cloud Services',
        amount: 150,
        currency: 'USD',
        category: 'Cloud Infrastructure',
        rationale: 'Idempotency integration test',
        idempotencyKey: idemKey
      };

      const firstIdem = await api('/api/purchases/request', {
        method: 'POST',
        token: cfoToken,
        body: idemBody
      });
      assert(firstIdem.status === 200, 'First idempotent request succeeds');
      assert(!!firstIdem.data?.transaction?.id, 'First request returns a transaction');

      const sameIdem = await api('/api/purchases/request', {
        method: 'POST',
        token: cfoToken,
        body: idemBody
      });
      assert(sameIdem.status === 200 && sameIdem.data?._idempotentReplay === true, 'Same key and payload replays original response');
      assert(sameIdem.data?.transaction?.id === firstIdem.data?.transaction?.id, 'Replay returns the original transaction ID');

      const mismatchedIdem = await api('/api/purchases/request', {
        method: 'POST',
        token: cfoToken,
        body: { ...idemBody, amount: 151 }
      });
      assert(mismatchedIdem.status === 409, 'Same key with different payload is rejected with 409');
      assert(mismatchedIdem.data?.error === 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST', 'Idempotency mismatch error code is precise');

      console.log('\nTest Suite 3b: Settings, Refund Guardrails & Attack Lab Isolation');

      const settingsBefore = await api('/api/settings', { token: cfoToken });
      assert(settingsBefore.status === 200 && settingsBefore.data?.settings?.companyName, 'CFO can read organization settings');

      const settingsPatch = await api('/api/settings', {
        method: 'PATCH',
        token: cfoToken,
        body: {
          companyName: 'HTTP Integration Holdings',
          baseCurrency: 'EUR',
          aiModel: 'gemini-2.5-pro',
          aiConfidenceThreshold: 88
        }
      });
      assert(settingsPatch.status === 200, 'CFO can persist organization settings');
      assert(settingsPatch.data?.settings?.companyName === 'HTTP Integration Holdings', 'Company name update is returned');
      assert(settingsPatch.data?.settings?.aiConfidenceThreshold === 88, 'Confidence threshold is returned as a number');

      const invalidSettings = await api('/api/settings', {
        method: 'PATCH',
        token: cfoToken,
        body: { baseCurrency: 'BTC' }
      });
      assert(invalidSettings.status === 400 && invalidSettings.data?.error === 'INVALID_BASE_CURRENCY', 'Invalid base currency is rejected');

      const analystSettings = await api('/api/settings', {
        method: 'PATCH',
        token: analystToken,
        body: { companyName: 'Analyst Override' }
      });
      assert(analystSettings.status === 403, 'Analyst cannot modify organization settings');

      const txsBeforeRefund = await api('/api/transactions', { token: cfoToken });
      const nonCaptured = txsBeforeRefund.data.transactions.find((t: any) => t.paymentState !== 'CAPTURED');
      const refundAttempt = await api(`/api/transactions/${nonCaptured.id}/refund`, {
        method: 'POST',
        token: cfoToken,
        body: { reason: 'Should be rejected because there is no captured PayPal payment.' }
      });
      assert(refundAttempt.status === 409 && refundAttempt.data?.error === 'TRANSACTION_NOT_REFUNDABLE', 'Refund of an uncaptured transaction is rejected');
      assert(!refundAttempt.data?.transaction?.refundId, 'Rejected refund does not fabricate a PayPal refund ID');

      const analystRefund = await api(`/api/transactions/${nonCaptured.id}/refund`, {
        method: 'POST',
        token: analystToken,
        body: { reason: 'Analyst should not be allowed to refund.' }
      });
      assert(analystRefund.status === 403, 'Analyst cannot issue refunds');

      const scenarios = await api('/api/attack-simulations', { token: analystToken });
      assert(scenarios.status === 200 && scenarios.data?.scenarios?.length === 7, 'Attack Lab exposes seven scenarios');
      assert(scenarios.data?.simulationOnly === true && scenarios.data?.paymentsExecuted === false, 'Attack Lab is labeled simulation-only');

      const txsBeforeSimulation = await api('/api/transactions', { token: cfoToken });
      const agentsBeforeSimulation = await api('/api/agents', { token: cfoToken });
      const auditBeforeSimulation = await api('/api/audit-logs', { token: cfoToken });
      const txCountBeforeSimulation = txsBeforeSimulation.data.transactions.length;
      const spendBeforeSimulation = agentsBeforeSimulation.data.agents
        .reduce((sum: number, agent: any) => sum + Number(agent.monthlySpent), 0);

      const simulation = await api('/api/attack-simulations/run', {
        method: 'POST',
        token: cfoToken,
        body: { scenarioId: 'PROMPT_INJECTION' }
      });
      assert(simulation.status === 200 && simulation.data?.result?.scenarioId === 'PROMPT_INJECTION', 'Attack Lab runs a real scenario');
      assert(simulation.data?.paymentsExecuted === false && simulation.data?.transactionCreated === false, 'Attack Lab reports no payment or transaction');
      assert(Array.isArray(simulation.data?.result?.checks) && simulation.data.result.checks.length > 0, 'Simulation returns real deterministic checks');

      const txsAfterSimulation = await api('/api/transactions', { token: cfoToken });
      const agentsAfterSimulation = await api('/api/agents', { token: cfoToken });
      const auditAfterSimulation = await api('/api/audit-logs', { token: cfoToken });
      const spendAfterSimulation = agentsAfterSimulation.data.agents
        .reduce((sum: number, agent: any) => sum + Number(agent.monthlySpent), 0);
      assert(txsAfterSimulation.data.transactions.length === txCountBeforeSimulation, 'Attack simulation creates no transaction');
      assert(Math.abs(spendAfterSimulation - spendBeforeSimulation) < 0.001, 'Attack simulation does not mutate agent spend');
      assert(
        auditAfterSimulation.data.logs.length === auditBeforeSimulation.data.logs.length + 1,
        'Attack simulation records exactly one audit event'
      );
      assert(
        auditAfterSimulation.data.logs.some((log: any) =>
          log.category === 'SIMULATION' && log.metadata?.scenarioId === 'PROMPT_INJECTION'
        ),
        'Attack simulation audit is categorized and scenario-tagged'
      );

      const unknownScenario = await api('/api/attack-simulations/run', {
        method: 'POST',
        token: cfoToken,
        body: { scenarioId: 'NOT_A_REAL_SCENARIO' }
      });
      assert(unknownScenario.status === 404 && unknownScenario.data?.error === 'UNKNOWN_SCENARIO', 'Unknown attack scenario is rejected');

      const genericUnknown = await api('/api/does-not-exist', { token: cfoToken });
      assert(genericUnknown.status === 404 && genericUnknown.data?.error === 'API_ROUTE_NOT_FOUND', 'Unknown API route returns safe 404');

      const healthResponse = await fetch(`${baseUrl}/api/health`);
      assert(healthResponse.headers.get('x-powered-by') === null, 'Express X-Powered-By header is disabled');
      assert(healthResponse.headers.get('x-content-type-options') === 'nosniff', 'Security headers include nosniff');
    }

    console.log('\nTest Suite 4: SQLite Persistence Across Restart');
    {
      const cfoLogin = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'elena.rostova@paypilot.demo', password: 'test-demo' }
      });
      const cfoToken = cfoLogin.data?.token as string;
      const beforeRestart = await api('/api/policies', { token: cfoToken });
      const policyCount = beforeRestart.data.policies.length;
      const hasIntegrationPolicy = beforeRestart.data.policies.some((p: any) => p.name === 'HTTP Integration Policy');
      assert(hasIntegrationPolicy, 'Created policy is present before restart');

      const persistedIdemKey = `http-restart-idem-${Date.now()}`;
      const persistedIdemBody = {
        agentId: 'agent_devops_01',
        vendor: 'AWS Cloud Services',
        amount: 125,
        currency: 'USD',
        category: 'Cloud Infrastructure',
        rationale: 'Idempotency persistence test',
        idempotencyKey: persistedIdemKey
      };
      const persistedIdem = await api('/api/purchases/request', {
        method: 'POST',
        token: cfoToken,
        body: persistedIdemBody
      });
      assert(persistedIdem.status === 200 && !!persistedIdem.data?.transaction?.id, 'Idempotent request is persisted before restart');

      await stopChild(child);
      child = null;

      child = spawn(process.execPath, [tsxCli, serverEntry], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          NODE_ENV: 'development',
          PORT: String(port),
          PAYPILOT_DB_PATH: dbPath,
          PAYPILOT_AUTH_MODE: 'demo',
          PAYPILOT_DEMO_PASSWORD: 'test-demo',
          PAYPILOT_DISABLE_VITE: '1'
        },
        stdio: ['ignore', 'pipe', 'pipe']
      });
      child.stdout?.on('data', chunk => {
        serverOutput += chunk.toString();
      });
      child.stderr?.on('data', chunk => {
        serverOutput += chunk.toString();
      });

      await waitForHealth(baseUrl);

      const relogin = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'elena.rostova@paypilot.demo', password: 'test-demo' }
      });
      const reloginToken = relogin.data?.token as string;

      const afterRestart = await api('/api/policies', { token: reloginToken });
      assert(
        afterRestart.data.policies.some((p: any) => p.name === 'HTTP Integration Policy'),
        'Created policy survived a server restart'
      );
      assert(afterRestart.data.policies.length === policyCount, 'Policy count is stable across restart');

      const txAfterRestart = await api('/api/transactions', { token: reloginToken });
      assert(
        txAfterRestart.data.transactions.some((t: any) => t.status === 'APPROVED_NOT_SETTLED'),
        'Approved-but-not-settled transaction survived restart'
      );

      const txCountAfterRestart = txAfterRestart.data.transactions.length;
      const idemReplayAfterRestart = await api('/api/purchases/request', {
        method: 'POST',
        token: reloginToken,
        body: persistedIdemBody
      });
      assert(
        idemReplayAfterRestart.status === 200 && idemReplayAfterRestart.data?._idempotentReplay === true,
        'Idempotency record survived restart'
      );
      assert(
        idemReplayAfterRestart.data?.transaction?.id === persistedIdem.data?.transaction?.id,
        'Replay after restart returns the original transaction'
      );

      const txAfterIdemReplay = await api('/api/transactions', { token: reloginToken });
      assert(
        txAfterIdemReplay.data.transactions.length === txCountAfterRestart,
        'Replay after restart does not create a duplicate transaction'
      );

      const riskAfterRestart = await api('/api/risk-settings', { token: reloginToken });
      assert(
        riskAfterRestart.data.riskSettings.velocityLimitPerHour === 7,
        'Risk settings survived restart'
      );

      const settingsAfterRestart = await api('/api/settings', { token: reloginToken });
      assert(
        settingsAfterRestart.data.settings.companyName === 'HTTP Integration Holdings',
        'Organization settings survived restart'
      );
      assert(
        settingsAfterRestart.data.settings.aiConfidenceThreshold === 88,
        'AI confidence threshold survived restart'
      );

      const auditAfterRestart = await api('/api/audit-logs', { token: reloginToken });
      assert(
        auditAfterRestart.data.logs.some((log: any) => log.category === 'SIMULATION'),
        'Simulation audit entry survived restart'
      );
    }
  } catch (error: any) {
    console.error('\nHTTP integration suite crashed:', error?.message || error);
    if (serverOutput) {
      console.error('Server output:\n', serverOutput);
    }
    testsFailed++;
  } finally {
    if (child) {
      await stopChild(child);
    }
    cleanupDatabase(dbPath);
  }

  console.log('\n====================================================');
  console.log(` HTTP Integration Complete: ${testsPassed} passed, ${testsFailed} failed`);
  console.log('====================================================\n');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

function stopChild(child: ChildProcess | null): Promise<void> {
  if (!child || child.killed || child.exitCode !== null) return Promise.resolve();

  return new Promise(resolve => {
    const timeout = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Already gone.
      }
      resolve();
    }, 3000);

    child.once('exit', () => {
      clearTimeout(timeout);
      resolve();
    });

    try {
      child.kill('SIGTERM');
    } catch {
      clearTimeout(timeout);
      resolve();
    }
  });
}

function cleanupDatabase(dbPath: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(`${dbPath}${suffix}`, { force: true });
    } catch {
      // Best-effort cleanup.
    }
  }
}

runHttpIntegrationSuite().catch(err => {
  console.error('HTTP integration suite crashed:', err);
  process.exit(1);
});

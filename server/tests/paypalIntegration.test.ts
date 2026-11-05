import { ServerStore } from '../store';
import { DeterministicPolicyEngine } from '../policyEngine';
import { PurchaseIntent, ServerApprovalRequest, ServerTransaction } from '../types';
import { PaymentStateMachine } from '../paypal/stateMachine';
import { PayPalSandboxClient } from '../paypal/client';
import { PayPalSettlementService } from '../paypal/service';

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

async function runPayPalTestSuite() {
  console.log('====================================================');
  console.log(' PayPilot PayPal Sandbox Payment Integration Tests');
  console.log('====================================================\n');

  // ---------------------------------------------------------------
  // Test Suite 1: State Machine Transition Integrity
  // ---------------------------------------------------------------
  console.log('Test Suite 1: Payment State Machine Lifecycle Transitions');
  {
    // Valid lifecycle progression
    let state = PaymentStateMachine.transition('CREATED', 'APPROVED');
    assert(state === 'APPROVED', 'Transition CREATED -> APPROVED is valid');

    state = PaymentStateMachine.transition(state, 'PAYPAL_ORDER_CREATED');
    assert(state === 'PAYPAL_ORDER_CREATED', 'Transition APPROVED -> PAYPAL_ORDER_CREATED is valid');

    state = PaymentStateMachine.transition(state, 'CAPTURED');
    assert(state === 'CAPTURED', 'Transition PAYPAL_ORDER_CREATED -> CAPTURED is valid');

    // Illegal state jump (e.g. DECLINED -> CAPTURED or CREATED -> CAPTURED)
    let caughtIllegalJump = false;
    try {
      PaymentStateMachine.transition('DECLINED', 'CAPTURED');
    } catch {
      caughtIllegalJump = true;
    }
    assert(caughtIllegalJump, 'Illegal jump DECLINED -> CAPTURED is rejected');

    let caughtBypassApproval = false;
    try {
      PaymentStateMachine.transition('PENDING_APPROVAL', 'CAPTURED');
    } catch {
      caughtBypassApproval = true;
    }
    assert(caughtBypassApproval, 'Direct jump PENDING_APPROVAL -> CAPTURED without approval is rejected');
  }

  // ---------------------------------------------------------------
  // Test Suite 2: OAuth Client Credentials & Missing Credentials Graceful Handling
  // ---------------------------------------------------------------
  console.log('\nTest Suite 2: OAuth Credentials & Graceful Degradation');
  {
    const unconfiguredClient = new PayPalSandboxClient();
    // Default env has no PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET
    const configStatus = unconfiguredClient.getConfigStatus();
    assert(configStatus.environment === 'MOCK_UNCONFIGURED' || configStatus.environment === 'SANDBOX', 'Reports configuration status accurately');
    assert(typeof configStatus.isConfigured === 'boolean', 'isConfigured is boolean');

    let caughtMissingCreds = false;
    try {
      if (!unconfiguredClient.isConfigured()) {
        await unconfiguredClient.getAccessToken();
      } else {
        caughtMissingCreds = true; // if configured in env, test passed
      }
    } catch (err: any) {
      caughtMissingCreds = err.message.includes('missing PAYPAL_CLIENT_ID') || err.message.includes('credentials');
    }
    assert(caughtMissingCreds, 'Throws clean, informative error when credentials missing (no fabricated tokens)');
  }

  // ---------------------------------------------------------------
  // Test Suite 3: Policy Engine Enforcement (BLOCKED Transactions Never Reach PayPal)
  // ---------------------------------------------------------------
  console.log('\nTest Suite 3: Policy Engine Gatekeeping (BLOCKED Never Reaches PayPal)');
  {
    const store = new ServerStore();
    const engine = new DeterministicPolicyEngine(store);
    const service = new PayPalSettlementService(store);

    // Purchase attempting blacklisted vendor
    const intent: PurchaseIntent = {
      requestId: 'req_blocked_pp',
      agentId: 'agent_devops_01',
      vendor: 'Anonymous P2P Crypto Exchange',
      amount: 100.00,
      currency: 'USD',
      category: 'Cloud Infrastructure',
      rationale: 'Unauthorized crypto purchase',
      submittedAt: new Date().toISOString()
    };

    const evaluation = engine.evaluate(intent);
    assert(evaluation.decision === 'BLOCKED', 'Policy engine blocks fraudulent transaction');

    const blockedTx: ServerTransaction = {
      id: 'tx_blocked_test',
      referenceNumber: 'PPLT-2026-99999',
      timestamp: new Date().toISOString(),
      agentId: intent.agentId,
      agentName: 'DevOps Sentinel Agent',
      agentRole: 'Infrastructure',
      vendor: intent.vendor,
      category: intent.category,
      amount: intent.amount,
      currency: intent.currency,
      status: 'BLOCKED',
      decision: evaluation.decision,
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '4491',
      rationale: intent.rationale,
      policyMatched: 'Blacklisted Merchant Guardrail',
      riskScore: 95,
      policyChecks: evaluation.checks,
      txHash: '0x1234'
    };

    let settlementRejected = false;
    try {
      await service.processSettlement(blockedTx);
    } catch (err: any) {
      settlementRejected = err.message.includes('SECURITY VIOLATION') && err.message.includes('BLOCKED');
    }
    assert(settlementRejected, 'Settlement engine refuses to process BLOCKED transaction');
  }

  // ---------------------------------------------------------------
  // Test Suite 4: Pending Approval Enforcement
  // ---------------------------------------------------------------
  console.log('\nTest Suite 4: Pending Approval Enforcement (No Settlement Before Sign-Off)');
  {
    const store = new ServerStore();
    const service = new PayPalSettlementService(store);

    const pendingTx: ServerTransaction = {
      id: 'tx_pending_test',
      referenceNumber: 'PPLT-2026-88888',
      timestamp: new Date().toISOString(),
      agentId: 'agent_procure_02',
      agentName: 'ProcureBot Intelligence',
      agentRole: 'Developer Tooling',
      vendor: 'GitHub Enterprise',
      category: 'Software & SaaS',
      amount: 850.00,
      currency: 'USD',
      status: 'PENDING_APPROVAL',
      decision: 'REQUIRES_HUMAN_APPROVAL',
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '7108',
      rationale: '40 Copilot seats',
      policyMatched: 'Over-Threshold Review',
      riskScore: 35,
      policyChecks: [],
      txHash: '0x5678'
      // approvedBy is undefined
    };

    let earlySettlementRejected = false;
    try {
      await service.processSettlement(pendingTx);
    } catch (err: any) {
      earlySettlementRejected = err.message.includes('requires human approval');
    }
    assert(earlySettlementRejected, 'Unapproved transaction cannot be settled prematurely');
  }

  // ---------------------------------------------------------------
  // Test Suite 5: Emergency Kill Switch Enforcement
  // ---------------------------------------------------------------
  console.log('\nTest Suite 5: Kill Switch Settlement Blockade');
  {
    const store = new ServerStore();
    store.setKillSwitch(true, 'Security Auditor');
    const service = new PayPalSettlementService(store);

    const validTx: ServerTransaction = {
      id: 'tx_killswitch_test',
      referenceNumber: 'PPLT-2026-77777',
      timestamp: new Date().toISOString(),
      agentId: 'agent_devops_01',
      agentName: 'DevOps Sentinel Agent',
      agentRole: 'Infrastructure',
      vendor: 'AWS Cloud Services',
      category: 'Cloud Infrastructure',
      amount: 45.00,
      currency: 'USD',
      status: 'COMPLETED',
      decision: 'APPROVED_AUTONOMOUSLY',
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '4491',
      rationale: 'Spot compute nodes',
      policyMatched: 'Cloud Infrastructure Auto-Threshold',
      riskScore: 8,
      policyChecks: [],
      txHash: '0x9999'
    };

    let killSwitchBlocked = false;
    try {
      await service.processSettlement(validTx);
    } catch (err: any) {
      killSwitchBlocked = err.message.includes('Master kill switch is active');
    }
    assert(killSwitchBlocked, 'Kill switch stops PayPal payment settlement unconditionally');
  }

  // ---------------------------------------------------------------
  // Test Suite 6: Duplicate Capture Prevention (Idempotent Settlement)
  // ---------------------------------------------------------------
  console.log('\nTest Suite 6: Duplicate Capture Prevention');
  {
    const store = new ServerStore();
    const service = new PayPalSettlementService(store);

    const alreadyCapturedTx: ServerTransaction = {
      id: 'tx_already_captured',
      referenceNumber: 'PPLT-2026-66666',
      timestamp: new Date().toISOString(),
      agentId: 'agent_devops_01',
      agentName: 'DevOps Sentinel Agent',
      agentRole: 'Infrastructure',
      vendor: 'AWS Cloud Services',
      category: 'Cloud Infrastructure',
      amount: 45.00,
      currency: 'USD',
      status: 'COMPLETED',
      decision: 'APPROVED_AUTONOMOUSLY',
      paymentState: 'CAPTURED',
      paypalOrderId: 'ORDER_SANDBOX_12345',
      paypalCaptureId: 'CAPTURE_SANDBOX_67890',
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '4491',
      rationale: 'Spot nodes',
      policyMatched: 'Auto-Threshold',
      riskScore: 8,
      policyChecks: [],
      txHash: '0xaaaa'
    };

    const result = await service.processSettlement(alreadyCapturedTx);
    assert(result.settled === true, 'Returns settled status');
    assert(result.paymentState === 'CAPTURED', 'Maintains CAPTURED state');
    assert(Boolean(result.warning?.includes('already captured')), 'Issues duplicate capture warning rather than re-capturing');
  }

  // ---------------------------------------------------------------
  // Test Suite 7: Invalid Webhook Signature Rejection
  // ---------------------------------------------------------------
  console.log('\nTest Suite 7: Webhook Signature Verification & SSRF Guard');
  {
    const client = new PayPalSandboxClient();

    // 7a: Missing signature headers
    const missingHeadersResult = await client.verifyWebhookSignature({
      webhookEvent: { event_type: 'PAYMENT.CAPTURE.COMPLETED' }
    });
    assert(missingHeadersResult.isValid === false, 'Rejects webhook missing PayPal signature headers');

    // 7b: SSRF protection on certUrl
    const ssrfResult = await client.verifyWebhookSignature({
      authAlgo: 'SHA256withRSA',
      certUrl: 'https://attacker.evil.com/fake_paypal_cert.pem', // Spoofed certificate URL
      transmissionId: 'tx-12345',
      transmissionSig: 'fake_sig',
      transmissionTime: new Date().toISOString(),
      webhookEvent: { event_type: 'PAYMENT.CAPTURE.COMPLETED' }
    });
    assert(ssrfResult.isValid === false, 'Rejects untrusted cert_url hostname (SSRF defense)');
    assert(Boolean(ssrfResult.reason?.includes('Untrusted cert_url')), 'Provides explicit SSRF rejection reason');
  }

  // ---------------------------------------------------------------
  // Test Suite 8: Webhook Event Reconciliation
  // ---------------------------------------------------------------
  console.log('\nTest Suite 8: Webhook Event Reconciliation');
  {
    const store = new ServerStore();
    const service = new PayPalSettlementService(store);

    const testTx: ServerTransaction = {
      id: 'tx_webhook_test_1',
      referenceNumber: 'PPLT-2026-55555',
      timestamp: new Date().toISOString(),
      agentId: 'agent_procure_02',
      agentName: 'ProcureBot Intelligence',
      agentRole: 'Developer Tooling',
      vendor: 'Linear Orbit',
      category: 'Software & SaaS',
      amount: 90.00,
      currency: 'USD',
      status: 'COMPLETED',
      decision: 'APPROVED_AUTONOMOUSLY',
      paymentState: 'PAYPAL_ORDER_CREATED',
      paypalOrderId: 'ORDER_WH_9988',
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '7108',
      rationale: 'Linear annual seats',
      policyMatched: 'Auto-Threshold',
      riskScore: 10,
      policyChecks: [],
      txHash: '0xbbbb'
    };

    store.addTransaction(testTx);

    // Simulate PAYMENT.CAPTURE.COMPLETED webhook event
    const webhookPayload = {
      id: 'WH_EVT_1001',
      event_type: 'PAYMENT.CAPTURE.COMPLETED',
      resource: {
        id: 'CAP_WH_776655',
        status: 'COMPLETED',
        custom_id: testTx.id,
        amount: { currency_code: 'USD', value: '90.00' }
      }
    };

    const reconciliation = await service.reconcileWebhookEvent(webhookPayload);
    assert(reconciliation.reconciled === true, 'Webhook matched and reconciled transaction');
    assert(testTx.paymentState === 'CAPTURED', 'Transaction paymentState transitioned to CAPTURED');
    assert(testTx.paypalCaptureId === 'CAP_WH_776655', 'Recorded verified PayPal Capture ID from webhook');
  }

  // ---------------------------------------------------------------
  // Test Suite 9: Human Officer Approval to Settlement Pipeline
  // ---------------------------------------------------------------
  console.log('\nTest Suite 9: Human Officer Approval to Settlement Flow');
  {
    const store = new ServerStore();
    const service = new PayPalSettlementService(store);

    const txToApprove: ServerTransaction = {
      id: 'tx_to_approve_1',
      referenceNumber: 'PPLT-2026-44444',
      timestamp: new Date().toISOString(),
      agentId: 'agent_secops_04',
      agentName: 'SecOps Compliance Bot',
      agentRole: 'Security',
      vendor: 'Snyk Security',
      category: 'Software & SaaS',
      amount: 2400.00,
      currency: 'USD',
      status: 'PENDING_APPROVAL',
      decision: 'REQUIRES_HUMAN_APPROVAL',
      paymentState: 'PENDING_APPROVAL',
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '3319',
      rationale: 'Annual container scanner',
      policyMatched: 'Multi-Sig Security',
      riskScore: 28,
      policyChecks: [],
      txHash: '0xcccc'
    };

    store.addTransaction(txToApprove);

    // Officer approves
    txToApprove.approvedBy = 'Elena Rostova (CFO)';
    txToApprove.approvedAt = new Date().toISOString();
    txToApprove.status = 'COMPLETED';

    const settlementResult = await service.processSettlement(txToApprove, 'Elena Rostova (CFO)');
    assert(
      settlementResult.paymentState === 'APPROVED' || settlementResult.paymentState === 'CAPTURED',
      'Approved transaction advances through payment state machine'
    );
  }

  // ---------------------------------------------------------------
  // Test Suite 10: Approval Replay Protection & Exactly-Once Spend
  // ---------------------------------------------------------------
  console.log('\nTest Suite 10: Approval Replay Protection & Exactly-Once Spend');
  {
    const store = new ServerStore();
    const agent = store.getAgent('agent_devops_01')!;
    const startingSpent = agent.monthlySpent;
    const startingCount = agent.totalTransactionsCount;

    const tx: ServerTransaction = {
      id: 'tx_replay_guard',
      referenceNumber: 'PPLT-2026-77777',
      timestamp: new Date().toISOString(),
      agentId: 'agent_devops_01',
      agentName: 'DevOps Sentinel Agent',
      agentRole: 'Infrastructure',
      vendor: 'Datadog Monitoring',
      category: 'Monitoring',
      amount: 1200,
      currency: 'USD',
      status: 'PENDING_APPROVAL',
      decision: 'REQUIRES_HUMAN_APPROVAL',
      paymentState: 'PENDING_APPROVAL',
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '4491',
      rationale: 'Additional observability seats',
      policyMatched: 'Over-Threshold Review',
      riskScore: 30,
      policyChecks: [],
      txHash: '0xdddd'
    };

    const approval: ServerApprovalRequest = {
      id: 'appr_replay_guard',
      transactionId: tx.id,
      agentId: tx.agentId,
      agentName: tx.agentName,
      agentRole: tx.agentRole,
      vendor: tx.vendor,
      category: tx.category,
      amount: tx.amount,
      submittedAt: tx.timestamp,
      urgency: 'STANDARD',
      triggerReason: 'Amount exceeds autonomous threshold',
      rationale: tx.rationale,
      riskScore: tx.riskScore,
      monthlyBudgetImpactPct: 15,
      policyViolations: [],
      escalationReasons: ['Amount exceeds autonomous threshold'],
      status: 'PENDING'
    };

    store.addTransaction(tx);
    store.addApproval(approval);

    const first = store.resolveApproval(approval.id, 'APPROVED', 'Approved once', 'Elena Rostova (CFO)');
    assert(first.ok === true, 'First approval decision succeeds');
    assert(tx.status === 'APPROVED_NOT_SETTLED', 'Approved transaction is not marked COMPLETED before capture');
    assert(tx.paymentState === 'APPROVED', 'Approved transaction payment state is APPROVED');

    const spendAfterFirst = agent.monthlySpent;
    const countAfterFirst = agent.totalTransactionsCount;
    assert(Math.abs(spendAfterFirst - (startingSpent + tx.amount)) < 0.001, 'Agent spend incremented exactly once on first approval');
    assert(countAfterFirst === startingCount + 1, 'Agent transaction count incremented exactly once');

    const second = store.resolveApproval(approval.id, 'APPROVED', 'Duplicate approval attempt', 'Elena Rostova (CFO)');
    assert(second.ok === false && second.code === 'ALREADY_RESOLVED', 'Second approval decision is rejected as already resolved');
    assert(Math.abs(agent.monthlySpent - spendAfterFirst) < 0.001, 'Duplicate approval does not increment agent spend');
    assert(agent.totalTransactionsCount === countAfterFirst, 'Duplicate approval does not increment transaction count');
    assert(tx.approvedBy === 'Elena Rostova (CFO)', 'Approval actor is recorded');

    const missing = store.resolveApproval('appr_does_not_exist', 'APPROVED', 'Nope', 'Elena Rostova (CFO)');
    assert(missing.ok === false && missing.code === 'NOT_FOUND', 'Unknown approval returns NOT_FOUND');
  }

  // ---------------------------------------------------------------
  // Test Suite 11: Payload-Bound Idempotency
  // ---------------------------------------------------------------
  console.log('\nTest Suite 11: Payload-Bound Idempotency Semantics');
  {
    const store = new ServerStore();
    const hashA = 'a'.repeat(64);
    const hashB = 'b'.repeat(64);

    const first = store.beginIdempotentRequest('idem-key-1', hashA);
    assert(first.state === 'NEW', 'First idempotency attempt starts as NEW/IN_FLIGHT');

    const inFlight = store.beginIdempotentRequest('idem-key-1', hashA);
    assert(inFlight.state === 'IN_FLIGHT', 'Concurrent duplicate with same payload is rejected as IN_FLIGHT');

    const mismatch = store.beginIdempotentRequest('idem-key-1', hashB);
    assert(mismatch.state === 'MISMATCH', 'Reusing a key with a different payload is rejected as MISMATCH');

    store.completeIdempotentRequest('idem-key-1', { success: true, amount: 10 });
    const replay = store.beginIdempotentRequest('idem-key-1', hashA);
    assert(replay.state === 'REPLAY', 'Completed same-payload request replays stored response');
    assert(replay.state === 'REPLAY' && replay.response.amount === 10, 'Replayed response is the original response');

    store.beginIdempotentRequest('idem-key-2', hashA);
    store.failIdempotentRequest('idem-key-2');
    const afterFailure = store.beginIdempotentRequest('idem-key-2', hashA);
    assert(afterFailure.state === 'NEW', 'Failed in-flight request can be retried');
  }

  // ---------------------------------------------------------------
  // Test Suite 12: Refund Lifecycle, Idempotency & Spend Reversal
  // ---------------------------------------------------------------
  console.log('\nTest Suite 12: Refund Lifecycle, Idempotency & Spend Reversal');
  {
    const refundedState = PaymentStateMachine.transition('CAPTURED', 'REFUNDED');
    assert(refundedState === 'REFUNDED', 'Transition CAPTURED -> REFUNDED is valid');

    let caughtRefundReplay = false;
    try {
      PaymentStateMachine.transition('REFUNDED', 'CAPTURED');
    } catch {
      caughtRefundReplay = true;
    }
    assert(caughtRefundReplay, 'REFUNDED is terminal and cannot return to CAPTURED');

    const store = new ServerStore();
    const agent = store.getAgent('agent_devops_01')!;
    const startingSpent = agent.monthlySpent;
    const startingCount = agent.totalTransactionsCount;

    const capturedTx: ServerTransaction = {
      id: 'tx_refund_guard_1',
      referenceNumber: 'PPLT-2026-88888',
      timestamp: new Date().toISOString(),
      agentId: agent.id,
      agentName: agent.name,
      agentRole: agent.role,
      vendor: 'Datadog Monitoring',
      category: 'Monitoring',
      amount: 100,
      currency: 'USD',
      status: 'COMPLETED',
      decision: 'APPROVED_AUTONOMOUSLY',
      paymentState: 'CAPTURED',
      paypalOrderId: 'ORDER_REFUND_1',
      paypalCaptureId: 'CAP_REFUND_1',
      isRealPayPalSettlement: true,
      paymentMethod: 'PAYPAL_SANDBOX_CARD',
      cardLast4: '4491',
      rationale: 'Refund lifecycle test',
      policyMatched: 'Auto-Threshold',
      riskScore: 10,
      policyChecks: [],
      txHash: '0xeeee',
      agentSpendApplied: true,
      agentSpendReversed: false
    };
    store.addTransaction(capturedTx);
    agent.monthlySpent = startingSpent + capturedTx.amount;
    agent.totalTransactionsCount = startingCount + 1;

    let refundCalls = 0;
    const mockClient = {
      isConfigured: () => true,
      refundCapture: async (captureId: string, options: { note: string; idempotencyKey: string }) => {
        refundCalls++;
        assert(captureId === 'CAP_REFUND_1', 'Refund targets the recorded PayPal capture');
        assert(options.idempotencyKey === `refund_${capturedTx.id}`, 'Refund sends a stable PayPal-Request-Id');
        return {
          refundId: 'REFUND_GUARD_1',
          status: 'COMPLETED',
          amount: { currency_code: 'USD', value: '100.00' },
          note: options.note,
          reconciledAt: new Date().toISOString()
        };
      }
    } as unknown as PayPalSandboxClient;

    const service = new PayPalSettlementService(store, mockClient);
    const refundResult = await service.refundTransaction(capturedTx.id, 'Elena Rostova (CFO)', 'Duplicate charge');
    assert(refundResult.refunded === true && refundResult.refund?.refundId === 'REFUND_GUARD_1', 'Refund records the real PayPal refund ID');
    assert(capturedTx.status === 'REFUNDED' && capturedTx.paymentState === 'REFUNDED', 'Transaction is marked REFUNDED');
    assert(capturedTx.refundId === 'REFUND_GUARD_1' && capturedTx.refundReason === 'Duplicate charge', 'Refund metadata is stored');
    assert(Math.abs(agent.monthlySpent - startingSpent) < 0.001, 'Committed agent spend is reversed on refund');
    assert(agent.totalTransactionsCount === startingCount, 'Agent transaction count is reversed on refund');

    const replay = await service.refundTransaction(capturedTx.id, 'Elena Rostova (CFO)', 'Retry');
    assert(replay.refunded === true && refundCalls === 1, 'Duplicate refund is an idempotent no-op without another PayPal call');
    assert(Math.abs(agent.monthlySpent - startingSpent) < 0.001, 'Duplicate refund does not double-reverse agent spend');

    const invalidTx: ServerTransaction = {
      ...capturedTx,
      id: 'tx_refund_invalid',
      paymentState: 'APPROVED',
      status: 'APPROVED_NOT_SETTLED',
      paypalCaptureId: undefined,
      isRealPayPalSettlement: false,
      agentSpendApplied: false,
      agentSpendReversed: false
    };
    store.addTransaction(invalidTx);
    let caughtInvalidRefund = false;
    try {
      await service.refundTransaction(invalidTx.id, 'Elena Rostova (CFO)');
    } catch (err: any) {
      caughtInvalidRefund = String(err.message).startsWith('TRANSACTION_NOT_REFUNDABLE');
    }
    assert(caughtInvalidRefund, 'Uncaptured transaction cannot be refunded');

    const webhookStore = new ServerStore();
    const webhookAgent = webhookStore.getAgent('agent_procure_02')!;
    const webhookStartSpent = webhookAgent.monthlySpent;
    const webhookTx: ServerTransaction = {
      ...capturedTx,
      id: 'tx_refund_webhook',
      referenceNumber: 'PPLT-2026-88889',
      agentId: webhookAgent.id,
      agentName: webhookAgent.name,
      agentRole: webhookAgent.role,
      paymentState: 'CAPTURED',
      status: 'COMPLETED',
      paypalCaptureId: 'CAP_REFUND_WEBHOOK',
      agentSpendApplied: true,
      agentSpendReversed: false
    };
    webhookStore.addTransaction(webhookTx);
    webhookAgent.monthlySpent = webhookStartSpent + webhookTx.amount;
    webhookAgent.totalTransactionsCount += 1;

    const webhookService = new PayPalSettlementService(webhookStore, mockClient);
    const refundEvent = {
      id: 'WH_REFUND_1',
      event_type: 'PAYMENT.CAPTURE.REFUNDED',
      resource: {
        id: 'REFUND_WEBHOOK_1',
        status: 'COMPLETED',
        custom_id: webhookTx.id,
        note_to_payer: 'Webhook refund',
        amount: { currency_code: 'USD', value: '100.00' }
      }
    };
    const firstReconcile = await webhookService.reconcileWebhookEvent(refundEvent);
    assert(firstReconcile.reconciled === true && webhookTx.status === 'REFUNDED', 'Refund webhook reconciles the transaction');
    assert(Math.abs(webhookAgent.monthlySpent - webhookStartSpent) < 0.001, 'Refund webhook reverses committed spend once');

    const duplicateReconcile = await webhookService.reconcileWebhookEvent(refundEvent);
    assert(
      duplicateReconcile.actionTaken.includes('already REFUNDED'),
      'Duplicate refund webhook is acknowledged without reapplying the refund'
    );
    assert(Math.abs(webhookAgent.monthlySpent - webhookStartSpent) < 0.001, 'Duplicate refund webhook does not double-reverse spend');
  }

  // ---------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------
  console.log('\n====================================================');
  console.log(` PayPal Test Execution Complete: ${testsPassed} passed, ${testsFailed} failed`);
  console.log('====================================================\n');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

runPayPalTestSuite().catch(err => {
  console.error('PayPal test suite crashed:', err);
  process.exit(1);
});

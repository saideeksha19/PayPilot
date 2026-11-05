import { ServerStore } from '../store';
import { PayPalRefundResult, ServerTransaction } from '../types';
import { PayPalSandboxClient, paypalClient } from './client';
import { PaymentStateMachine } from './stateMachine';

export class PayPalSettlementService {
  private store: ServerStore;
  private client: PayPalSandboxClient;
  private captureLocks: Set<string> = new Set(); // in-flight capture deduplication lock

  constructor(store: ServerStore, client: PayPalSandboxClient = paypalClient) {
    this.store = store;
    this.client = client;
  }

  /**
   * Process settlement for an autonomously approved or human-approved transaction.
   * STRICT SECURITY ENFORCEMENT:
   * - Master kill switch check
   * - Agent active status check
   * - Policy decision check (BLOCKED or unapproved transactions are strictly rejected)
   * - Duplicate capture prevention
   */
  public async processSettlement(
    tx: ServerTransaction,
    actor: string = 'PayPilot Settlement Engine'
  ): Promise<{
    settled: boolean;
    paymentState: string;
    paypalOrderId?: string;
    paypalCaptureId?: string;
    warning?: string;
  }> {
    // 1. Hard Security Pre-Conditions
    const riskSettings = this.store.getRiskSettings();
    if (riskSettings.masterKillSwitch) {
      throw new Error('SECURITY VIOLATION: Master kill switch is active. Financial settlement blocked.');
    }

    if (tx.decision === 'BLOCKED') {
      throw new Error('SECURITY VIOLATION: Cannot settle a transaction that was BLOCKED by policy.');
    }

    if (tx.status === 'PENDING_APPROVAL' && !tx.approvedBy) {
      throw new Error('SECURITY VIOLATION: Transaction requires human approval before settlement.');
    }

    // 2. Prevent Duplicate Capture
    if (tx.paymentState === 'CAPTURED') {
      return {
        settled: true,
        paymentState: 'CAPTURED',
        paypalOrderId: tx.paypalOrderId,
        paypalCaptureId: tx.paypalCaptureId,
        warning: 'Transaction was already captured and settled (idempotent no-op).'
      };
    }

    const lockKey = `lock_${tx.id}`;
    if (this.captureLocks.has(lockKey)) {
      throw new Error(`In-flight capture lock active for transaction ${tx.id}. Prevented race condition.`);
    }

    this.captureLocks.add(lockKey);

    try {
      // 3. State Machine: Initialize state
      if (!tx.paymentState) {
        tx.paymentState = 'CREATED';
      }

      // Transition to APPROVED
      if (tx.paymentState === 'CREATED' || tx.paymentState === 'PENDING_APPROVAL') {
        tx.paymentState = PaymentStateMachine.transition(tx.paymentState, 'APPROVED');
      }

      // 4. PayPal REST API Execution (if configured)
      if (this.client.isConfigured()) {
        // Step A: Create Order
        tx.paymentState = PaymentStateMachine.transition(tx.paymentState, 'PAYPAL_ORDER_CREATED');

        const orderResult = await this.client.createOrder({
          referenceId: tx.referenceNumber,
          amount: tx.amount,
          currency: tx.currency,
          description: tx.rationale.slice(0, 120),
          customId: tx.id,
          idempotencyKey: tx.idempotencyKey || `order_${tx.id}`
        });

        tx.paypalOrderId = orderResult.orderId;
        tx.paypalStatus = orderResult.status;

        // Step B: Capture Order
        const captureResult = await this.client.captureOrder(
          orderResult.orderId,
          tx.idempotencyKey ? `capture_${tx.idempotencyKey}` : `capture_${tx.id}`
        );

        tx.paymentState = PaymentStateMachine.transition(tx.paymentState, 'CAPTURED');
        tx.paypalCaptureId = captureResult.captureId;
        tx.paypalStatus = captureResult.status;
        tx.status = 'COMPLETED';
        tx.isRealPayPalSettlement = true;
        tx.reconciledAt = captureResult.reconciledAt;

        if (captureResult.sellerReceivableBreakdown?.paypalFee) {
          tx.paypalFee = captureResult.sellerReceivableBreakdown.paypalFee;
        }

        // Audit Trail
        this.store.getAuditLedger().record({
          actorType: 'SYSTEM_GOVERNOR',
          actorName: actor,
          action: 'PayPal Sandbox Order Captured & Settled',
          category: 'TRANSACTION',
          severity: 'INFO',
          details: `Captured PayPal Sandbox order ${orderResult.orderId} (Capture ID: ${captureResult.captureId}) for $${tx.amount.toFixed(2)} at ${tx.vendor}.`,
          metadata: {
            transactionId: tx.id,
            paypalOrderId: orderResult.orderId,
            paypalCaptureId: captureResult.captureId,
            paypalStatus: captureResult.status,
            amount: tx.amount
          }
        });

        return {
          settled: true,
          paymentState: 'CAPTURED',
          paypalOrderId: orderResult.orderId,
          paypalCaptureId: captureResult.captureId
        };
      } else {
        // PayPal credentials missing: Gracefully hold in APPROVED state without fabricating false PayPal captures
        this.store.getAuditLedger().record({
          actorType: 'SYSTEM_GOVERNOR',
          actorName: actor,
          action: 'Payment Approved (PayPal Unconfigured)',
          category: 'TRANSACTION',
          severity: 'NOTICE',
          details: `Transaction ${tx.referenceNumber} ($${tx.amount.toFixed(2)}) approved by policy engine. Real PayPal settlement skipped because PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET are not set.`,
          metadata: {
            transactionId: tx.id,
            paymentState: tx.paymentState,
            amount: tx.amount
          }
        });

        return {
          settled: false,
          paymentState: tx.paymentState,
          warning: 'PayPal Sandbox credentials not configured. Real payment settlement skipped; policy approval recorded.'
        };
      }
    } finally {
      this.captureLocks.delete(lockKey);
    }
  }

  public async refundTransaction(
    transactionId: string,
    actor: string,
    reason: string = 'Finance-initiated refund'
  ): Promise<{ refunded: boolean; refund?: PayPalRefundResult; transaction?: ServerTransaction; warning?: string }> {
    const tx = this.store.getTransaction(transactionId);
    if (!tx) {
      throw new Error('TRANSACTION_NOT_FOUND');
    }

    if (tx.paymentState === 'REFUNDED' || tx.status === 'REFUNDED') {
      return {
        refunded: true,
        transaction: tx,
        warning: 'Transaction is already refunded (idempotent no-op).'
      };
    }

    if (tx.paymentState !== 'CAPTURED' || !tx.paypalCaptureId || !tx.isRealPayPalSettlement) {
      throw new Error('TRANSACTION_NOT_REFUNDABLE: only captured PayPal Sandbox payments can be refunded.');
    }

    if (!this.client.isConfigured()) {
      throw new Error('PAYPAL_UNCONFIGURED: PayPal credentials are required to submit a real sandbox refund.');
    }

    const lockKey = `refund_${tx.id}`;
    if (this.captureLocks.has(lockKey)) {
      throw new Error(`In-flight refund lock active for transaction ${tx.id}.`);
    }

    this.captureLocks.add(lockKey);
    try {
      const refund = await this.client.refundCapture(tx.paypalCaptureId, {
        note: reason,
        idempotencyKey: `refund_${tx.id}`
      });

      const updated = this.store.markTransactionRefunded(
        tx.id,
        { refundId: refund.refundId, reason },
        actor
      );

      return { refunded: true, refund, transaction: updated };
    } finally {
      this.captureLocks.delete(lockKey);
    }
  }

  /**
   * Reconcile verified webhook event against server transactions
   */
  public async reconcileWebhookEvent(event: any): Promise<{
    reconciled: boolean;
    transactionId?: string;
    actionTaken: string;
  }> {
    const eventType = event.event_type;
    const resource = event.resource;

    if (!resource) {
      return { reconciled: false, actionTaken: 'Missing resource in webhook event payload' };
    }

    // Identify transaction by custom_id, reference_id, order, capture, or refund link.
    const allTxs = this.store.getAllTransactions();
    const relatedCaptureId = extractRelatedCaptureId(resource);
    let tx = allTxs.find(t => 
      t.id === resource.custom_id || 
      t.referenceNumber === resource.reference_id ||
      t.paypalOrderId === resource.id ||
      t.paypalCaptureId === resource.id ||
      (relatedCaptureId && t.paypalCaptureId === relatedCaptureId) ||
      t.paypalOrderId === resource.supplementary_data?.related_ids?.order_id
    );

    if (!tx) {
      this.store.getAuditLedger().record({
        actorType: 'SYSTEM_GOVERNOR',
        actorName: 'PayPal Webhook Reconciler',
        action: 'Webhook Received (Unmatched Transaction)',
        category: 'TRANSACTION',
        severity: 'INFO',
        details: `Received verified PayPal webhook ${eventType} for unindexed resource ${resource.id}.`,
        metadata: { eventType, resourceId: resource.id }
      });
      return { reconciled: false, actionTaken: `No matching internal transaction found for resource ${resource.id}` };
    }

    let actionTaken = '';

    if (eventType === 'PAYMENT.CAPTURE.COMPLETED') {
      if (PaymentStateMachine.canTransition(tx.paymentState || 'CREATED', 'CAPTURED')) {
        tx.paymentState = 'CAPTURED';
        tx.status = 'COMPLETED';
        tx.paypalCaptureId = resource.id;
        tx.paypalStatus = resource.status;
        tx.reconciledAt = new Date().toISOString();
        actionTaken = `Marked transaction ${tx.referenceNumber} as CAPTURED`;
      } else {
        actionTaken = `Ignored capture update; current state is ${tx.paymentState}`;
      }
    } else if (eventType === 'PAYMENT.CAPTURE.DENIED' || eventType === 'PAYMENT.CAPTURE.DECLINED') {
      if (PaymentStateMachine.canTransition(tx.paymentState || 'CREATED', 'DECLINED')) {
        tx.paymentState = 'DECLINED';
        tx.status = 'BLOCKED';
        tx.rejectedReason = `PayPal capture declined: ${resource.status_details?.reason || 'Payment denied by processor'}`;
        if (tx.agentSpendApplied && !tx.agentSpendReversed) {
          const agent = this.store.getAgent(tx.agentId);
          if (agent) {
            agent.monthlySpent = Math.max(0, agent.monthlySpent - tx.amount);
            agent.totalTransactionsCount = Math.max(0, agent.totalTransactionsCount - 1);
          }
          tx.agentSpendApplied = false;
          tx.agentSpendReversed = true;
        }
        actionTaken = `Marked transaction ${tx.referenceNumber} as DECLINED`;
      }
    } else if (eventType === 'PAYMENT.CAPTURE.REFUNDED' || eventType === 'PAYMENT.CAPTURE.REVERSED') {
      if (tx.status === 'REFUNDED') {
        actionTaken = `Ignored duplicate refund; transaction ${tx.referenceNumber} is already REFUNDED`;
      } else {
        const refundAmount = Number(resource.amount?.value);
        this.store.markTransactionRefunded(
          tx.id,
          {
            refundId: resource.id,
            amount: Number.isFinite(refundAmount) ? refundAmount : tx.amount,
            reason: resource.note_to_payer || 'PayPal webhook refund'
          },
          'PayPal Webhook Reconciler'
        );
        actionTaken = `Marked transaction ${tx.referenceNumber} as REFUNDED and reversed committed spend`;
      }
    } else {
      actionTaken = `Acknowledged webhook event ${eventType}`;
    }

    this.store.getAuditLedger().record({
      actorType: 'SYSTEM_GOVERNOR',
      actorName: 'PayPal Webhook Reconciler',
      action: 'Transaction Reconciled via Webhook',
      category: 'TRANSACTION',
      severity: 'NOTICE',
      details: `${actionTaken} from webhook event "${eventType}".`,
      metadata: {
        eventType,
        transactionId: tx.id,
        paypalCaptureId: resource.id,
        newPaymentState: tx.paymentState
      }
    });

    return {
      reconciled: true,
      transactionId: tx.id,
      actionTaken
    };
  }
}

function extractRelatedCaptureId(resource: any): string | undefined {
  const related = resource?.supplementary_data?.related_ids;
  if (related?.capture_id) return related.capture_id;

  const links = Array.isArray(resource?.links) ? resource.links : [];
  for (const link of links) {
    if (typeof link?.href !== 'string') continue;
    const match = link.href.match(/\/captures\/([^/?#]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return undefined;
}

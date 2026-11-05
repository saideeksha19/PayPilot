import { PaymentState } from '../types';

export class PaymentStateMachine {
  private static readonly VALID_TRANSITIONS: Record<PaymentState, PaymentState[]> = {
    CREATED: ['PENDING_APPROVAL', 'APPROVED', 'DECLINED', 'FAILED'],
    PENDING_APPROVAL: ['APPROVED', 'DECLINED', 'CANCELLED'],
    APPROVED: ['PAYPAL_ORDER_CREATED', 'FAILED', 'CANCELLED'],
    PAYPAL_ORDER_CREATED: ['AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED'],
    AUTHORIZED: ['CAPTURED', 'FAILED', 'CANCELLED'],
    CAPTURED: ['REFUNDED'],
    REFUNDED: [],
    DECLINED: [], // Terminal decline
    FAILED: [],   // Terminal failure
    CANCELLED: [] // Terminal cancellation
  };

  /**
   * Check if transition from currentState to nextState is permitted.
   */
  public static canTransition(current: PaymentState, next: PaymentState): boolean {
    if (current === next) return true; // idempotent self-transition
    const allowed = this.VALID_TRANSITIONS[current] || [];
    return allowed.includes(next);
  }

  /**
   * Transition to next state or throw a security exception.
   */
  public static transition(current: PaymentState, next: PaymentState): PaymentState {
    if (!this.canTransition(current, next)) {
      throw new Error(
        `Illegal payment state transition rejected: cannot transition from "${current}" to "${next}". Valid targets: [${(this.VALID_TRANSITIONS[current] || []).join(', ')}]`
      );
    }
    return next;
  }

  public static isTerminal(state: PaymentState): boolean {
    return ['CAPTURED', 'REFUNDED', 'DECLINED', 'FAILED', 'CANCELLED'].includes(state);
  }
}

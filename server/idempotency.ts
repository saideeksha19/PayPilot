import crypto from 'crypto';

export interface CanonicalPurchaseRequest {
  agentId: string;
  vendor: string;
  amount: number;
  currency: string;
  category: string;
  rationale: string;
}

/**
 * Normalize user-supplied purchase fields into a stable canonical shape.
 * The resulting hash binds an idempotency key to exactly one request.
 */
export function buildPurchaseRequestFingerprint(input: CanonicalPurchaseRequest): string {
  const canonical = {
    agentId: String(input.agentId || '').trim(),
    vendor: normalizeText(input.vendor),
    amount: normalizeAmount(input.amount),
    currency: String(input.currency || 'USD').trim().toUpperCase(),
    category: normalizeText(input.category),
    rationale: normalizeText(input.rationale)
  };

  return crypto
    .createHash('sha256')
    .update(JSON.stringify(canonical))
    .digest('hex');
}

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeAmount(value: unknown): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'NaN';
  return amount.toFixed(2);
}

import { PayPalCaptureResult, PayPalConfigStatus, PayPalOrderResult, PayPalRefundResult } from '../types';

export class PayPalSandboxClient {
  private clientId: string;
  private clientSecret: string;
  private baseUrl: string;
  private webhookId: string;

  private cachedToken: string | null = null;
  private tokenExpiresAt: number = 0;

  constructor() {
    this.clientId = process.env.PAYPAL_CLIENT_ID || '';
    this.clientSecret = process.env.PAYPAL_CLIENT_SECRET || '';
    this.baseUrl = (process.env.PAYPAL_BASE_URL || 'https://api-m.sandbox.paypal.com').replace(/\/$/, '');
    this.webhookId = process.env.PAYPAL_WEBHOOK_ID || '';
  }

  public isConfigured(): boolean {
    return Boolean(this.clientId.trim() && this.clientSecret.trim());
  }

  public getConfigStatus(): PayPalConfigStatus {
    const isConfigured = this.isConfigured();
    const masked = this.clientId 
      ? `${this.clientId.slice(0, 7)}••••••••${this.clientId.slice(-4)}`
      : undefined;

    return {
      isConfigured,
      clientIdConfigured: Boolean(this.clientId),
      clientSecretConfigured: Boolean(this.clientSecret),
      webhookConfigured: Boolean(this.webhookId),
      baseUrl: this.baseUrl,
      maskedClientId: masked,
      environment: isConfigured ? 'SANDBOX' : 'MOCK_UNCONFIGURED'
    };
  }

  /**
   * OAuth 2.0 Client Credentials Authentication
   * Caches access token securely on server-side with automatic expiration refresh.
   */
  public async getAccessToken(): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error('PayPal Sandbox credentials not configured: missing PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET.');
    }

    // Check cached token with 60s safety buffer
    if (this.cachedToken && Date.now() < this.tokenExpiresAt - 60000) {
      return this.cachedToken;
    }

    const authHeader = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');

    const res = await fetch(`${this.baseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: 'grant_type=client_credentials'
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`PayPal OAuth token request failed (${res.status}): ${errText}`);
    }

    const data: any = await res.json();
    if (!data.access_token) {
      throw new Error('PayPal OAuth response did not contain an access_token.');
    }

    const token: string = data.access_token;
    this.cachedToken = token;
    const expiresInSeconds = typeof data.expires_in === 'number' ? data.expires_in : 32400; // default 9h
    this.tokenExpiresAt = Date.now() + expiresInSeconds * 1000;

    return token;
  }

  /**
   * Create PayPal Order with intent 'CAPTURE'
   */
  public async createOrder(params: {
    referenceId: string;
    amount: number;
    currency?: string;
    description?: string;
    customId?: string;
    idempotencyKey?: string;
  }): Promise<PayPalOrderResult> {
    const token = await this.getAccessToken();
    const currency = (params.currency || 'USD').toUpperCase();
    const formattedAmount = params.amount.toFixed(2);

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };

    if (params.idempotencyKey) {
      headers['PayPal-Request-Id'] = params.idempotencyKey;
    }

    const orderPayload = {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: params.referenceId,
          description: params.description || 'PayPilot Autonomous Spend Disbursement',
          custom_id: params.customId || params.referenceId,
          amount: {
            currency_code: currency,
            value: formattedAmount
          }
        }
      ]
    };

    const res = await fetch(`${this.baseUrl}/v2/checkout/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify(orderPayload)
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`PayPal Orders creation failed (${res.status}): ${errText}`);
    }

    const data: any = await res.json();
    return {
      orderId: data.id,
      status: data.status,
      links: data.links
    };
  }

  /**
   * Capture PayPal Order Payment
   */
  public async captureOrder(orderId: string, idempotencyKey?: string): Promise<PayPalCaptureResult> {
    const token = await this.getAccessToken();

    const headers: Record<string, string> = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };

    if (idempotencyKey) {
      headers['PayPal-Request-Id'] = idempotencyKey;
    }

    const res = await fetch(`${this.baseUrl}/v2/checkout/orders/${orderId}/capture`, {
      method: 'POST',
      headers,
      body: JSON.stringify({})
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`PayPal Order Capture failed (${res.status}): ${errText}`);
    }

    const data: any = await res.json();
    const purchaseUnit = data.purchase_units?.[0];
    const capture = purchaseUnit?.payments?.captures?.[0];

    if (!capture) {
      throw new Error(`PayPal Capture response missing capture record: status ${data.status}`);
    }

    return {
      orderId: data.id,
      captureId: capture.id,
      status: capture.status,
      amount: capture.amount,
      sellerReceivableBreakdown: capture.seller_receivable_breakdown ? {
        paypalFee: capture.seller_receivable_breakdown.paypal_fee,
        netAmount: capture.seller_receivable_breakdown.net_amount
      } : undefined,
      reconciledAt: new Date().toISOString()
    };
  }

  /**
   * Refund a captured PayPal payment. Full refunds omit the amount so PayPal
   * refunds the remaining captured balance.
   */
  public async refundCapture(
    captureId: string,
    params: {
      amount?: number;
      currency?: string;
      note?: string;
      idempotencyKey?: string;
    } = {}
  ): Promise<PayPalRefundResult> {
    const token = await this.getAccessToken();
    const headers: Record<string, string> = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };

    if (params.idempotencyKey) {
      headers['PayPal-Request-Id'] = params.idempotencyKey;
    }

    const payload: Record<string, unknown> = {};
    if (typeof params.amount === 'number') {
      payload.amount = {
        value: params.amount.toFixed(2),
        currency_code: (params.currency || 'USD').toUpperCase()
      };
    }
    if (params.note) {
      payload.note_to_payer = params.note.slice(0, 255);
    }

    const res = await fetch(`${this.baseUrl}/v2/payments/captures/${captureId}/refund`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`PayPal refund failed (${res.status}): ${errText}`);
    }

    const data: any = await res.json();
    return {
      refundId: data.id,
      status: data.status,
      amount: data.amount,
      note: data.note_to_payer,
      reconciledAt: new Date().toISOString()
    };
  }

  /**
   * Verify Incoming PayPal Webhook Signature using PayPal's REST verification API
   */
  public async verifyWebhookSignature(params: {
    authAlgo?: string;
    certUrl?: string;
    transmissionId?: string;
    transmissionSig?: string;
    transmissionTime?: string;
    webhookEvent: any;
  }): Promise<{ isValid: boolean; reason?: string }> {
    const {
      authAlgo,
      certUrl,
      transmissionId,
      transmissionSig,
      transmissionTime,
      webhookEvent
    } = params;

    if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime || !webhookEvent) {
      return { isValid: false, reason: 'Missing mandatory PayPal signature headers in webhook request' };
    }

    // SSRF Guard: Verify cert URL belongs to authentic PayPal domains
    try {
      const parsedUrl = new URL(certUrl);
      const allowedHosts = [
        'api.sandbox.paypal.com',
        'api-m.sandbox.paypal.com',
        'api.paypal.com',
        'api-m.paypal.com'
      ];
      if (!allowedHosts.includes(parsedUrl.hostname) || parsedUrl.protocol !== 'https:') {
        return { isValid: false, reason: `Untrusted cert_url domain: ${parsedUrl.hostname}` };
      }
    } catch {
      return { isValid: false, reason: 'Malformed cert_url in webhook signature' };
    }

    if (!this.webhookId) {
      return { isValid: false, reason: 'PAYPAL_WEBHOOK_ID not configured on server' };
    }

    try {
      const token = await this.getAccessToken();

      const verificationPayload = {
        auth_algo: authAlgo,
        cert_url: certUrl,
        transmission_id: transmissionId,
        transmission_sig: transmissionSig,
        transmission_time: transmissionTime,
        webhook_id: this.webhookId,
        webhook_event: webhookEvent
      };

      const res = await fetch(`${this.baseUrl}/v1/notifications/verify-webhook-signature`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(verificationPayload)
      });

      if (!res.ok) {
        const errText = await res.text();
        return { isValid: false, reason: `Verification API returned status ${res.status}: ${errText}` };
      }

      const data: any = await res.json();
      const isSuccess = data.verification_status === 'SUCCESS';
      return {
        isValid: isSuccess,
        reason: isSuccess ? undefined : `Verification status: ${data.verification_status}`
      };
    } catch (err: any) {
      return { isValid: false, reason: err.message || 'Verification call failed' };
    }
  }

  /**
   * Health Test: Verifies connectivity with PayPal Sandbox
   */
  public async testConnection(): Promise<{ success: boolean; connected: boolean; message: string; latencyMs?: number; details?: any }> {
    if (!this.isConfigured()) {
      return {
        success: false,
        connected: false,
        message: 'PayPal credentials are not set. Configure PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in the environment.'
      };
    }

    const start = Date.now();
    try {
      const token = await this.getAccessToken();
      const latencyMs = Date.now() - start;
      return {
        success: true,
        connected: true,
        latencyMs,
        message: 'Successfully authenticated with PayPal Sandbox REST API.',
        details: {
          baseUrl: this.baseUrl,
          tokenValidUntil: new Date(this.tokenExpiresAt).toISOString(),
          webhookConfigured: Boolean(this.webhookId)
        }
      };
    } catch (err: any) {
      return {
        success: false,
        connected: false,
        latencyMs: Date.now() - start,
        message: `Connection test failed: ${err.message}`
      };
    }
  }
}

export const paypalClient = new PayPalSandboxClient();

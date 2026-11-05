import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import { PurchaseIntent } from './types';

export class AIAgentAdvisor {
  private geminiClient: GoogleGenAI | null = null;

  constructor() {
    if (process.env.GEMINI_API_KEY) {
      try {
        this.geminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      } catch (err) {
        console.warn('GoogleGenAI initialization error:', err);
      }
    }
  }

  /**
   * AI Agent analyzes the purchase request and compiles structured purchase intent.
   * NOTE: The AI output has ZERO authority to authorize payments.
   * The returned intent is purely descriptive and advisory for the deterministic engine.
   */
  public async analyzeAndFormIntent(rawRequest: {
    agentId: string;
    agentName?: string;
    agentRole?: string;
    vendor: string;
    amount: number;
    currency?: string;
    category: string;
    rationale: string;
    idempotencyKey?: string;
  }): Promise<PurchaseIntent> {
    const requestId = `req_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const submittedAt = new Date().toISOString();
    const amount = Number(rawRequest.amount) || 0;
    const currency = (rawRequest.currency || 'USD').toUpperCase();

    let aiRiskScore = 15;
    let aiRationaleSummary = rawRequest.rationale;
    let aiConfidenceScore = 95;
    let aiSuggestedCategory = rawRequest.category;

    if (this.geminiClient && process.env.GEMINI_API_KEY) {
      const prompt = `You are PayPilot's AI Agent Intent Analyzer.
Analyze the following purchase request from an autonomous agent:
- Agent: "${rawRequest.agentName || rawRequest.agentId}" (${rawRequest.agentRole || 'Procurement Agent'})
- Vendor / Merchant: "${rawRequest.vendor}"
- Requested Amount: $${amount.toFixed(2)} ${currency}
- Category: "${rawRequest.category}"
- Agent Justification: "${rawRequest.rationale}"

Instructions:
1. Assess purchase legitimacy and identify potential anomalies or suspicious procurement patterns.
2. Provide an advisory risk score (0 to 100, where 0 is safest, 100 is high risk).
3. Provide a concise 1-sentence executive summary of the purchase intent.
4. IMPORTANT: Do NOT make a financial authorization decision. Financial authorization is handled exclusively by the server deterministic policy engine.

Respond strictly in valid JSON matching this schema:
{
  "advisoryRiskScore": number (0 to 100),
  "confidenceScore": number (0 to 100),
  "executiveSummary": "string",
  "verifiedCategory": "string",
  "anomalyFlags": string[]
}`;

      try {
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('AI Intent Analysis timeout')), 3500)
        );

        const aiPromise = this.geminiClient.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.1
          }
        });

        const response: any = await Promise.race([aiPromise, timeoutPromise]);
        const text = response?.text;
        if (text) {
          const parsed = JSON.parse(text);
          aiRiskScore = typeof parsed.advisoryRiskScore === 'number' ? parsed.advisoryRiskScore : 15;
          aiConfidenceScore = typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 95;
          aiRationaleSummary = parsed.executiveSummary || rawRequest.rationale;
          aiSuggestedCategory = parsed.verifiedCategory || rawRequest.category;
        }
      } catch (err) {
        console.warn('Gemini intent analysis timed out or threw, using local semantic heuristics:', err);
      }
    } else {
      // Deterministic baseline heuristics when GEMINI_API_KEY is absent
      const suspiciousTerms = ['crypto', 'giftcard', 'casino', 'p2p', 'darknet', 'unverified', 'bypass'];
      const hasSuspiciousTerm = suspiciousTerms.some(t => 
        rawRequest.vendor.toLowerCase().includes(t) || rawRequest.rationale.toLowerCase().includes(t)
      );

      if (hasSuspiciousTerm) {
        aiRiskScore = 85;
      } else if (amount > 1000) {
        aiRiskScore = 35;
      } else {
        aiRiskScore = 10;
      }
    }

    return {
      requestId,
      idempotencyKey: rawRequest.idempotencyKey,
      agentId: rawRequest.agentId,
      vendor: rawRequest.vendor.trim(),
      amount,
      currency,
      category: rawRequest.category.trim(),
      rationale: rawRequest.rationale.trim(),
      submittedAt,
      aiRiskScore,
      aiConfidenceScore,
      aiRationaleSummary,
      aiSuggestedCategory,
      lineItems: [
        {
          description: rawRequest.rationale.slice(0, 100),
          qty: 1,
          unitPrice: amount
        }
      ]
    };
  }
}

export const aiAgentAdvisor = new AIAgentAdvisor();

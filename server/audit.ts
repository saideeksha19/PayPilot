import crypto from 'crypto';
import { ServerAuditLog } from './types';

const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export class AuditLedger {
  private logs: ServerAuditLog[] = [];
  private onChange?: () => void;

  constructor(initialLogs: ServerAuditLog[] = [], onChange?: () => void) {
    if (initialLogs.length > 0) {
      this.logs = [...initialLogs];
    }
    this.onChange = onChange;
  }

  public getLogs(): ServerAuditLog[] {
    return [...this.logs];
  }

  public getLatestHash(): string {
    if (this.logs.length === 0) {
      return GENESIS_HASH;
    }
    return this.logs[0].entryHash; // Most recent is at index 0 or tail; let's store newest first
  }

  public record(entry: Omit<ServerAuditLog, 'id' | 'timestamp' | 'previousHash' | 'entryHash'>): ServerAuditLog {
    const timestamp = new Date().toISOString();
    const id = `audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    
    // We chain to previous log
    const previousHash = this.logs.length > 0 ? this.logs[0].entryHash : GENESIS_HASH;

    const payload = `${previousHash}|${timestamp}|${id}|${entry.actorType}|${entry.actorName}|${entry.action}|${entry.category}|${entry.severity}|${entry.details}|${JSON.stringify(entry.metadata || {})}`;
    const entryHash = crypto.createHash('sha256').update(payload).digest('hex');

    const newLog: ServerAuditLog = {
      id,
      timestamp,
      actorType: entry.actorType,
      actorName: entry.actorName,
      actorEmail: entry.actorEmail,
      action: entry.action,
      category: entry.category,
      severity: entry.severity,
      details: entry.details,
      ipAddress: entry.ipAddress,
      metadata: entry.metadata,
      previousHash,
      entryHash
    };

    // Prepend so latest is index 0
    this.logs.unshift(newLog);
    this.onChange?.();
    return newLog;
  }

  public verifyIntegrity(): { isValid: boolean; brokenAtId?: string; totalVerified: number } {
    if (this.logs.length === 0) {
      return { isValid: true, totalVerified: 0 };
    }

    // Traverse from oldest to newest (tail to head)
    for (let i = this.logs.length - 1; i >= 0; i--) {
      const current = this.logs[i];
      const nextOlder = i < this.logs.length - 1 ? this.logs[i + 1] : null;
      const expectedPrevHash = nextOlder ? nextOlder.entryHash : GENESIS_HASH;

      if (current.previousHash !== expectedPrevHash) {
        return {
          isValid: false,
          brokenAtId: current.id,
          totalVerified: this.logs.length - 1 - i
        };
      }

      const payload = `${current.previousHash}|${current.timestamp}|${current.id}|${current.actorType}|${current.actorName}|${current.action}|${current.category}|${current.severity}|${current.details}|${JSON.stringify(current.metadata || {})}`;
      const computedHash = crypto.createHash('sha256').update(payload).digest('hex');

      if (computedHash !== current.entryHash) {
        return {
          isValid: false,
          brokenAtId: current.id,
          totalVerified: this.logs.length - 1 - i
        };
      }
    }

    return { isValid: true, totalVerified: this.logs.length };
  }
}

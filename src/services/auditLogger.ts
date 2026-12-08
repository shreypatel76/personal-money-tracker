import { db } from '../db';
import type { AuditAction, AuditLog } from '../types';

export async function logAudit(params: {
  userId: string;
  entityType: AuditLog['entityType'];
  entityId: string;
  action: AuditAction;
  details: string;
  previousValue?: unknown;
  newValue?: unknown;
}): Promise<void> {
  try {
    const entry: AuditLog = {
      id: crypto.randomUUID(),
      userId: params.userId,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      details: params.details,
      previousValueJson: params.previousValue ? JSON.stringify(params.previousValue) : undefined,
      newValueJson: params.newValue ? JSON.stringify(params.newValue) : undefined,
      timestamp: new Date().toISOString(),
    };
    await db.auditLogs.add(entry);
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

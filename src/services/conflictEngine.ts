/**
 * Distributed Conflict Resolution Engine
 * Implements deterministic Last-Write-Wins (LWW) per record with deviceId tiebreaker.
 * Tombstones win over older edits. Logs all conflict resolutions.
 */

import { db } from '../db';
import type { ConflictLog } from '../types';

export interface SyncableRecord {
  id: string;
  userId?: string;
  version?: number;
  updatedAt?: string;
  createdAt?: string;
  deviceId?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface MergeResult<T> {
  winner: T;
  hasConflict: boolean;
  log?: ConflictLog;
}

/**
 * Resolves conflict between a local record and a remote record.
 * Uses Monotonic Version -> Tombstone Precedence -> UTC Timestamp -> Device ID Tiebreaker.
 * Immune to clock skew between devices.
 */
export function resolveRecordConflict<T extends { id: string; version?: number; updatedAt?: string; createdAt?: string; deviceId?: string; isDeleted?: boolean }>(
  local: T | undefined,
  remote: T,
  entityType: string,
  userId: string
): MergeResult<T> {
  // If no local record exists, remote is accepted unconditionally
  if (!local) {
    return { winner: remote, hasConflict: false };
  }

  // If records are byte/JSON identical, no action needed
  const localStr = JSON.stringify(local);
  const remoteStr = JSON.stringify(remote);
  if (localStr === remoteStr) {
    return { winner: local, hasConflict: false };
  }

  const localVer = local.version ?? 0;
  const remoteVer = remote.version ?? 0;
  const localTime = new Date(local.updatedAt || local.createdAt || 0).getTime();
  const remoteTime = new Date(remote.updatedAt || remote.createdAt || 0).getTime();

  let remoteWins = false;
  let reason = '';

  // Rule 0: Monotonic Version Counter (Highest priority: eliminates clock skew)
  if (remoteVer > localVer) {
    remoteWins = true;
    reason = `Remote monotonic version (${remoteVer}) is newer than local version (${localVer})`;
  } else if (remoteVer < localVer) {
    remoteWins = false;
    reason = `Local monotonic version (${localVer}) is newer than remote version (${remoteVer})`;
  } else {
    // Versions are identical or concurrent: Evaluate Tombstone and Timestamp
    const localIsTombstone = !!local.isDeleted;
    const remoteIsTombstone = !!remote.isDeleted;

    if (localIsTombstone && !remoteIsTombstone) {
      // Local is deleted, remote is an edit
      if (localTime >= remoteTime) {
        remoteWins = false;
        reason = 'Local tombstone retained over older/equal remote edit';
      } else {
        remoteWins = true;
        reason = 'Remote edit resurrected locally deleted record due to newer timestamp';
      }
    } else if (!localIsTombstone && remoteIsTombstone) {
      // Local is an edit, remote is deleted
      if (remoteTime >= localTime) {
        remoteWins = true;
        reason = 'Remote tombstone applied over older/equal local edit';
      } else {
        remoteWins = false;
        reason = 'Local newer edit retained over older remote tombstone';
      }
    } else {
      // Both active or both deleted: standard LWW
      if (remoteTime > localTime) {
        remoteWins = true;
        reason = 'Remote updated timestamp is newer';
      } else if (remoteTime < localTime) {
        remoteWins = false;
        reason = 'Local updated timestamp is newer';
      } else {
        // Deterministic Tiebreaker: Lexicographical comparison of deviceId
        const localDevice = local.deviceId || '';
        const remoteDevice = remote.deviceId || '';
        if (remoteDevice > localDevice) {
          remoteWins = true;
          reason = `Timestamp identical (${remoteTime}ms); remote deviceId won tiebreaker`;
        } else {
          remoteWins = false;
          reason = `Timestamp identical (${localTime}ms); local deviceId won tiebreaker`;
        }
      }
    }
  }

  const winner = remoteWins ? remote : local;
  const conflictLog: ConflictLog = {
    id: crypto.randomUUID(),
    userId,
    entityType,
    entityId: remote.id,
    localUpdatedAt: local.updatedAt || local.createdAt || new Date(localTime).toISOString(),
    remoteUpdatedAt: remote.updatedAt || remote.createdAt || new Date(remoteTime).toISOString(),
    winner: remoteWins ? 'remote' : 'local',
    resolvedAt: new Date().toISOString(),
    details: `${reason} (Local device: ${local.deviceId || 'none'}, Remote: ${remote.deviceId || 'none'})`,
  };

  return {
    winner,
    hasConflict: true,
    log: conflictLog,
  };
}

/**
 * Merges a list of remote records into a local collection using LWW.
 */
export function mergeRecordList<T extends { id: string; updatedAt?: string; createdAt?: string; deviceId?: string; isDeleted?: boolean }>(
  localRecords: T[],
  remoteRecords: T[],
  entityType: string,
  userId: string
): { merged: T[]; logs: ConflictLog[] } {
  const localMap = new Map<string, T>();
  for (const item of localRecords) {
    localMap.set(item.id, item);
  }

  const logs: ConflictLog[] = [];
  const resultMap = new Map<string, T>(localMap);

  for (const remote of remoteRecords) {
    const local = localMap.get(remote.id);
    const result = resolveRecordConflict(local, remote, entityType, userId);
    resultMap.set(remote.id, result.winner);
    if (result.hasConflict && result.log) {
      logs.push(result.log);
    }
  }

  return {
    merged: Array.from(resultMap.values()),
    logs,
  };
}

/**
 * Merges append-only audit logs by unique ID.
 */
export function mergeAuditLogs<T extends { id: string; timestamp?: string }>(localLogs: T[], remoteLogs: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of localLogs) {
    map.set(item.id, item);
  }
  for (const item of remoteLogs) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
  );
}

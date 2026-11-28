import type { Tx } from "@/lib/db";

export type Changes = Record<string, { old: unknown; new: unknown }>;

/** The fields that differ, as { field: { old, new } }; null when nothing changed. */
export function diffFields<T extends Record<string, unknown>>(
  before: T,
  after: T,
  fields: readonly (keyof T & string)[],
): Changes | null {
  const out: Changes = {};
  for (const f of fields) {
    if (before[f] !== after[f]) out[f] = { old: before[f] ?? null, new: after[f] ?? null };
  }
  return Object.keys(out).length ? out : null;
}

/** Write one line to the audit log. Never put secrets in `changes`. */
export async function recordAudit(
  tx: Tx,
  entry: {
    organizationId: string;
    actorId: string;
    action: string;
    entity: string;
    entityId: string;
    label?: string;
    changes?: Changes | null;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      organizationId: entry.organizationId,
      actorId: entry.actorId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      label: entry.label ?? null,
      meta: entry.changes ? JSON.parse(JSON.stringify(entry.changes)) : undefined,
    },
  });
}

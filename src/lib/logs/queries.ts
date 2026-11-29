import { db } from "@/lib/db";
import { bankActorNames } from "@/lib/actors";
import type { Session } from "@/lib/auth/session";

export const PAGE_SIZE = 25;
export type LogFilters = { who: string; action: string; entity: string; from: string; to: string; page: number };
export type LogRow = {
  id: string;
  createdAt: Date;
  actor: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  label: string | null;
  changes: { field: string; old: unknown; new: unknown }[];
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const startOfDayEAT = (d: string) => new Date(`${d}T00:00:00+03:00`);

type DbLog = { id: string; createdAt: Date; actorId: string | null; action: string; entity: string; entityId: string | null; label: string | null; meta: unknown };

/** The audit log for the organisation. Read-only on purpose: nothing in the app edits or deletes entries. */
export async function listAudit(session: Session, f: LogFilters) {
  const where = {
    organizationId: session.organizationId,
    ...(f.who ? { actorId: f.who } : {}),
    ...(f.action ? { action: f.action } : {}),
    ...(f.entity ? { entity: f.entity } : {}),
    ...(DAY.test(f.from) || DAY.test(f.to)
      ? {
          createdAt: {
            ...(DAY.test(f.from) ? { gte: startOfDayEAT(f.from) } : {}),
            ...(DAY.test(f.to) ? { lt: new Date(startOfDayEAT(f.to).getTime() + 86_400_000) } : {}),
          },
        }
      : {}),
  };
  try {
    const [rows, total, users, actions, entities] = await Promise.all([
      db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (Math.max(1, f.page) - 1) * PAGE_SIZE, take: PAGE_SIZE }),
      db.auditLog.count({ where }),
      db.user.findMany({ where: { organizationId: session.organizationId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      db.auditLog.groupBy({ by: ["action"], where: { organizationId: session.organizationId } }),
      db.auditLog.groupBy({ by: ["entity"], where: { organizationId: session.organizationId } }),
    ]);
    const names = new Map([...(users as { id: string; name: string }[]).map((u) => [u.id, u.name] as const), ...(await bankActorNames((rows as DbLog[]).map((r) => r.actorId)))]);
    return {
      total,
      rows: (rows as DbLog[]).map<LogRow>((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        actor: r.actorId ? (names.get(r.actorId) ?? null) : null,
        action: r.action,
        entity: r.entity,
        entityId: r.entityId,
        label: r.label,
        changes: r.meta && typeof r.meta === "object" ? Object.entries(r.meta as Record<string, { old?: unknown; new?: unknown }>).map(([field, v]) => ({ field, old: v?.old ?? null, new: v?.new ?? null })) : [],
      })),
      users: users as { id: string; name: string }[],
      actions: (actions as { action: string }[]).map((a) => a.action).sort(),
      entities: (entities as { entity: string }[]).map((e) => e.entity).sort(),
    };
  } catch (e) {
    console.error("Audit log query failed:", e);
    return null;
  }
}

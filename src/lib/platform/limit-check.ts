import type { Tx } from "@/lib/db";
import type { Key } from "@/i18n";
import { effectiveLimits, hasRoom, type Kind, type Limits } from "./limits";

type Client = Pick<Tx, "organization" | "subscriptionPlan" | "user" | "farmer">;

/** What a shop is using and what it may use: its plan's limits, replaced by its own special deal where set. */
export async function usageFor(c: Client, organizationId: string): Promise<{ limits: Limits; users: number; farmers: number }> {
  const org = (await c.organization.findFirst({ where: { id: organizationId }, select: { plan: true, limitUsers: true, limitFarmers: true } })) as { plan: string; limitUsers: number | null; limitFarmers: number | null } | null;
  const plan = org ? ((await c.subscriptionPlan.findUnique({ where: { code: org.plan }, select: { maxUsers: true, maxFarmers: true } })) as { maxUsers: number | null; maxFarmers: number | null } | null) : null;
  const [users, farmers] = await Promise.all([c.user.count({ where: { organizationId, active: true } }), c.farmer.count({ where: { organizationId } })]);
  return { limits: effectiveLimits(plan, { limitUsers: org?.limitUsers ?? null, limitFarmers: org?.limitFarmers ?? null }), users, farmers };
}

/** null when one more of this kind may be added; otherwise the message to show. */
export async function roomFor(c: Client, organizationId: string, kind: Kind): Promise<Key | null> {
  const u = await usageFor(c, organizationId);
  return hasRoom(u.limits[kind], kind === "users" ? u.users : u.farmers) ? null : kind === "users" ? "limits.users" : "limits.farmers";
}

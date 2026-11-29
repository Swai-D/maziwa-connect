import { db } from "@/lib/db";

/** Names for actors that are banks, not users. Bank actions are saved with actorId "bank:<clientId>". */
export async function bankActorNames(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const clientIds = [...new Set(ids.filter((x): x is string => !!x && x.startsWith("bank:")).map((x) => x.slice(5)))];
  if (!clientIds.length) return new Map();
  const rows = (await db.bankClient.findMany({ where: { id: { in: clientIds } }, select: { id: true, name: true } })) as { id: string; name: string }[];
  return new Map(rows.map((r) => [`bank:${r.id}`, r.name]));
}

import { db } from "@/lib/db";
import { DEFAULT_CONFIG, computeScore, dayOf, type ScoreConfig, type ScoreResult } from "./core";

/** Only the last 400 days of deliveries are read; the first-delivery day and the delivery count come from one grouped query. */
const LOOKBACK_DAYS = 400;
const NOT_COUNTED = ["DRAFT", "REJECTED"] as const;

type DeliveryRow = { farmerId: string; createdAt: Date; litres: unknown; grade: string | null; totalAmount: unknown; status: string };
type Totals = { farmerId: string; _min: { createdAt: Date | null }; _count: { _all: number } };

/** Scores for any number of farmers of one organisation, with two database queries in total. */
export async function scoreFarmers(organizationId: string, farmerIds: string[], now = new Date(), cfg: ScoreConfig = DEFAULT_CONFIG): Promise<Map<string, ScoreResult>> {
  const out = new Map<string, ScoreResult>();
  if (!farmerIds.length) return out;

  const where = { organizationId, farmerId: { in: farmerIds }, status: { notIn: [...NOT_COUNTED] } };
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000);
  const [rows, totals] = await Promise.all([
    db.delivery.findMany({
      where: { ...where, createdAt: { gte: since } },
      select: { farmerId: true, createdAt: true, litres: true, grade: true, totalAmount: true, status: true },
    }) as Promise<DeliveryRow[]>,
    db.delivery.groupBy({ by: ["farmerId"], where, _min: { createdAt: true }, _count: { _all: true } }) as unknown as Promise<Totals[]>,
  ]);

  const byFarmer = new Map<string, DeliveryRow[]>();
  for (const r of rows) {
    const list = byFarmer.get(r.farmerId);
    if (list) list.push(r);
    else byFarmer.set(r.farmerId, [r]);
  }
  const totalFor = new Map(totals.map((t) => [t.farmerId, t]));
  const asOf = dayOf(now);

  for (const id of farmerIds) {
    const t = totalFor.get(id);
    out.set(
      id,
      computeScore(
        (byFarmer.get(id) ?? []).map((r) => ({
          date: dayOf(r.createdAt),
          litres: Number(r.litres),
          grade: r.grade,
          total: r.totalAmount === null || r.totalAmount === undefined ? null : Number(r.totalAmount),
          status: r.status,
        })),
        asOf,
        { firstDelivery: t?._min.createdAt ? dayOf(t._min.createdAt) : undefined, totalDeliveries: t?._count._all },
        cfg,
      ),
    );
  }
  return out;
}

export async function scoreFarmer(organizationId: string, farmerId: string): Promise<ScoreResult> {
  const map = await scoreFarmers(organizationId, [farmerId]);
  return map.get(farmerId) as ScoreResult;
}

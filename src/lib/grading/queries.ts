import { db } from "@/lib/db";
import { parseRules, type GradingRules } from "./engine";

export type GradingProfileRow = {
  id: string;
  name: string;
  version: number;
  active: boolean;
  effectiveFrom: string;
  createdAt: string;
  rules: GradingRules | null;
  used: number;
};

/** Every grading profile for the organisation, active first. `rules` is null when the stored JSON
 *  is damaged, so the screen can still offer to repair it instead of failing. */
export async function listGradingProfiles(organizationId: string): Promise<GradingProfileRow[] | null> {
  try {
    const rows = await db.gradingProfile.findMany({
      where: { organizationId },
      orderBy: [{ active: "desc" }, { effectiveFrom: "desc" }, { version: "desc" }],
      include: { _count: { select: { deliveries: true } } },
    });
    return rows.map((row) => {
      let rules: GradingRules | null = null;
      try {
        rules = parseRules(row.rules);
      } catch (e) {
        console.error(`Grading profile ${row.id} has invalid rules:`, e);
      }
      return {
        id: row.id,
        name: row.name,
        version: row.version,
        active: row.active,
        effectiveFrom: row.effectiveFrom.toISOString(),
        createdAt: row.createdAt.toISOString(),
        rules,
        used: row._count.deliveries,
      };
    });
  } catch (e) {
    console.error("Could not load grading profiles:", e);
    return null;
  }
}

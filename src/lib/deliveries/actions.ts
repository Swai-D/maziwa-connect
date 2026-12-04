"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { farmerScope } from "@/lib/farmers/queries";
import { gradeMilk, parseReadings, type Grade, type ReadingError } from "@/lib/grading/engine";
import { priceDelivery } from "@/lib/pricing";
import { newTrackingCode } from "@/lib/track";
import { formatNumber, nextSequence } from "@/lib/sequence";
import type { Key } from "@/i18n";
import { getSetup } from "./queries";

export type FarmerHit = { id: string; code: string; fullName: string; phone: string };

/** Farmer picker for the New Delivery form. */
export async function searchFarmers(q: string): Promise<FarmerHit[]> {
  const session = await requireSection("new-delivery");
  const term = String(q ?? "").trim().slice(0, 60);
  if (term.length < 2) return [];
  const digits = term.replace(/\D/g, "");
  try {
    return (await db.farmer.findMany({
      where: {
        ...farmerScope(session),
        OR: [
          { fullName: { contains: term, mode: "insensitive" } },
          { code: { contains: term, mode: "insensitive" } },
          ...(digits.length >= 3 ? [{ phone: { contains: digits.replace(/^0/, "") } }] : []),
        ],
      },
      orderBy: { fullName: "asc" },
      take: 8,
      select: { id: true, code: true, fullName: true, phone: true },
    })) as FarmerHit[];
  } catch (e) {
    console.error("Farmer search failed:", e);
    return [];
  }
}

type SavedStatus = "PENDING_APPROVAL" | "GRADED" | "REJECTED";

export type RecordResult =
  | { ok: true; id: string; number: string; grade: Grade; status: SavedStatus; total: number | null }
  | { ok: false; error?: Key; litres?: Key; readings?: Record<string, ReadingError> };

const ERR = {
  litres: "delivery.err.litres",
  farmer: "delivery.err.farmer",
  noSetup: "delivery.err.noSetup",
  noCenter: "delivery.err.noCenter",
  server: "delivery.err.server",
} as const satisfies Record<string, Key>;

/** Save a delivery. The grade, price and total are worked out HERE from the saved rules and prices;
 *  anything the browser calculated for the preview is ignored. */
export async function recordDelivery(input: unknown): Promise<RecordResult> {
  const session = await requireSection("new-delivery");
  const i = (input ?? {}) as { farmerId?: unknown; litres?: unknown; readings?: unknown };
  if (typeof i.farmerId !== "string" || !i.farmerId) return { ok: false, error: ERR.farmer };

  const litresText = String(i.litres ?? "").trim().replace(",", ".");
  const litres = Number(litresText);
  if (!/^\d+(\.\d{1,2})?$/.test(litresText) || !(litres > 0) || litres > 10000) return { ok: false, litres: ERR.litres };

  try {
    const setup = await getSetup(session.organizationId);
    if (!setup) return { ok: false, error: ERR.noSetup };
    const raw = i.readings && typeof i.readings === "object" ? (i.readings as Record<string, string>) : {};
    const parsed = parseReadings(setup.profile.rules, raw);
    if (!parsed.ok) return { ok: false, readings: parsed.errors };

    const farmer = await db.farmer.findFirst({ where: { id: i.farmerId, ...farmerScope(session) }, select: { id: true, centerId: true } });
    if (!farmer) return { ok: false, error: ERR.farmer };

    const result = gradeMilk(setup.profile.rules, parsed.readings);
    const price = result.accepted ? setup.prices[result.grade as keyof typeof setup.prices] : null;
    const total = price === null ? null : priceDelivery(litres, price);
    const status: SavedStatus = !result.accepted ? "REJECTED" : price === null ? "GRADED" : "PENDING_APPROVAL";
    const temperature = typeof parsed.readings.temperature === "number" ? parsed.readings.temperature : null;

    // A hard-to-guess code for public tracking. Checked before saving; the database also refuses a repeat.
    let trackingCode = newTrackingCode();
    for (let i = 0; i < 5 && (await db.delivery.findUnique({ where: { trackingCode }, select: { id: true } })); i++) trackingCode = newTrackingCode();

    const created = await db.$transaction(async (tx: Tx) => {
      const number = formatNumber("DL", await nextSequence(tx, session.organizationId, "delivery"));
      const delivery = await tx.delivery.create({
        data: {
          organizationId: session.organizationId,
          number,
          trackingCode,
          centerId: farmer.centerId,
          farmerId: farmer.id,
          recordedById: session.userId,
          litres,
          temperatureC: temperature,
          measurements: JSON.parse(JSON.stringify({ readings: parsed.readings, assessment: result.assessment, limiting: result.limiting })),
          gradingProfileId: setup.profile.id,
          grade: result.grade,
          pricePerLitre: price,
          totalAmount: total,
          status,
          rejectionReason: result.accepted ? null : "grade4",
          events: {
            create: [
              { fromStatus: null, toStatus: "GRADED", actorId: session.userId },
              ...(status === "GRADED" ? [] : [{ fromStatus: "GRADED" as const, toStatus: status, actorId: "system", note: result.accepted ? null : "grade4" }]),
            ],
          },
        },
        select: { id: true, number: true },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "CREATE",
        entity: "Delivery",
        entityId: delivery.id,
        label: delivery.number,
      });
      return delivery as { id: string; number: string };
    });

    revalidatePath("/deliveries");
    revalidatePath("/dashboard");
    return { ok: true, id: created.id, number: created.number, grade: result.grade, status, total };
  } catch (e) {
    console.error("Recording delivery failed:", e);
    return { ok: false, error: ERR.server };
  }
}

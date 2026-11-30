import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { farmerScope } from "@/lib/farmers/queries";
import type { AnimalView } from "./core";

type Row = {
  id: string;
  tag: string;
  sex: AnimalView["sex"];
  breed: string | null;
  birthDate: Date | null;
  status: AnimalView["status"];
  lastVaccinatedAt: Date | null;
};

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** The animals of one farmer the signed-in user may see. Active animals come first. */
export async function listAnimals(session: Session, farmerId: string): Promise<AnimalView[]> {
  try {
    const rows = (await db.animal.findMany({
      where: { farmerId, organizationId: session.organizationId, farmer: farmerScope(session) },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      select: { id: true, tag: true, sex: true, breed: true, birthDate: true, status: true, lastVaccinatedAt: true },
    })) as Row[];
    return rows.map((r) => ({
      id: r.id,
      tag: r.tag,
      sex: r.sex,
      breed: r.breed,
      birthDate: day(r.birthDate),
      status: r.status,
      lastVaccinatedAt: day(r.lastVaccinatedAt),
    }));
  } catch (e) {
    console.error("Herd list failed:", e);
    return [];
  }
}

/**
 * Put the TDB GN 534/2020 grading rules into force for every organisation that has a
 * grading profile. A new profile version is created and the old one switched off, so
 * deliveries recorded under the old rules keep the profile they were graded with.
 *
 *   npm run db:tdb-rules
 */
import { PrismaClient } from "@prisma/client";
import { DEFAULT_PROFILE_NAME, DEFAULT_RULES } from "../src/lib/grading/default-rules";

const db = new PrismaClient();

async function main() {
  const rules = JSON.parse(JSON.stringify(DEFAULT_RULES));
  const orgs = await db.organization.findMany({ select: { id: true, name: true } });

  for (const org of orgs) {
    const active = await db.gradingProfile.findFirst({
      where: { organizationId: org.id, active: true },
      orderBy: { version: "desc" },
    });

    if (active?.name === DEFAULT_PROFILE_NAME) {
      await db.gradingProfile.update({ where: { id: active.id }, data: { rules } });
      console.log(`${org.name}: updated ${active.name} v${active.version}`);
      continue;
    }

    const max = await db.gradingProfile.aggregate({ where: { organizationId: org.id }, _max: { version: true } });
    const version = (max._max.version ?? 0) + 1;
    await db.$transaction([
      db.gradingProfile.updateMany({ where: { organizationId: org.id, active: true }, data: { active: false } }),
      db.gradingProfile.create({ data: { organizationId: org.id, name: DEFAULT_PROFILE_NAME, version, active: true, rules } }),
    ]);
    console.log(`${org.name}: created ${DEFAULT_PROFILE_NAME} v${version}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

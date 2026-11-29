/**
 * Minimal bootstrap data so you can sign in: one organisation, one center and one user per role.
 * Usage:  SEED_PASSWORD='a-long-password' npm run db:seed
 * Re-running is safe (users are matched by email). Richer demo data arrives in PR 10.
 */
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generateApiKey } from "../src/lib/bank/keys";
import { ILLUSTRATIVE_PRICES, ILLUSTRATIVE_PROFILE_NAME, ILLUSTRATIVE_RULES } from "../src/lib/grading/default-rules";

const db = new PrismaClient();

const USERS: { email: string; name: string; role: Role; atCenter: boolean }[] = [
  { email: "admin@maziwa.local", name: "Platform Admin", role: "ADMIN", atCenter: false },
  { email: "manager@maziwa.local", name: "Center Manager", role: "CENTER_MANAGER", atCenter: true },
  { email: "operator@maziwa.local", name: "Center Operator", role: "OPERATOR", atCenter: true },
  { email: "bank@maziwa.local", name: "Bank Officer", role: "BANK_OFFICER", atCenter: false },
];

async function main() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 10) {
    throw new Error("Set SEED_PASSWORD to at least 10 characters.");
  }
  const passwordHash = await bcrypt.hash(password, 12);

  const org =
    (await db.organization.findFirst({ where: { name: "Demo Dairy Cooperative" } })) ??
    (await db.organization.create({ data: { name: "Demo Dairy Cooperative" } }));
  const center =
    (await db.center.findFirst({ where: { organizationId: org.id, name: "Demo Collection Center" } })) ??
    (await db.center.create({
      data: { organizationId: org.id, name: "Demo Collection Center", region: "Kilimanjaro" },
    }));

  for (const u of USERS) {
    await db.user.upsert({
      where: { email: u.email },
      update: { passwordHash, active: true },
      create: {
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash,
        organizationId: org.id,
        centerId: u.atCenter ? center.id : null,
      },
    });
  }
  // Grading rules and prices so a delivery can be recorded straight away.
  // ILLUSTRATIVE numbers, not the TDB regulation: replace them once TDB confirms the rules.
  const hasProfile = await db.gradingProfile.findFirst({ where: { organizationId: org.id, active: true } });
  if (!hasProfile) {
    await db.gradingProfile.create({
      data: { organizationId: org.id, name: ILLUSTRATIVE_PROFILE_NAME, version: 1, active: true, rules: JSON.parse(JSON.stringify(ILLUSTRATIVE_RULES)) },
    });
  }
  const hasPrices = await db.priceList.findFirst({ where: { organizationId: org.id, active: true } });
  if (!hasPrices) {
    await db.priceList.create({
      data: {
        organizationId: org.id,
        name: "Illustrative prices",
        active: true,
        items: { create: Object.entries(ILLUSTRATIVE_PRICES).map(([grade, pricePerLitre]) => ({ grade: grade as "GRADE_1" | "GRADE_2" | "GRADE_3", pricePerLitre })) },
      },
    });
  }
  // A demo bank so approved deliveries have somewhere to go. The key is shown ONCE, here; only its hash is stored.
  const hasBank = await db.bankClient.findFirst({ where: { organizationId: org.id } });
  if (!hasBank) {
    const { key, hash } = generateApiKey();
    await db.bankClient.create({ data: { organizationId: org.id, name: "Demo Bank", apiKeyHash: hash } });
    console.log(`Demo Bank API key (copy it now, it is not shown again):\n  ${key}`);
  }
  console.log(`Seeded ${USERS.length} users for "${org.name}".`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

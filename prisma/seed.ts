/**
 * Bootstrap and demo data.
 *   - one reserved PLATFORM organisation with a platform administrator (runs the shops, sees counts only)
 *   - two separate demo shops, each with its own center, users, grading rules, prices, bank and farmers,
 *     so you can show that one shop can never see the other's records.
 * Usage:  SEED_PASSWORD='a-long-password' npm run db:seed
 * Re-running is safe (matched by name / email / code). Every demo account uses SEED_PASSWORD.
 */
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generateApiKey } from "../src/lib/bank/keys";
import { DEFAULT_PRICES, DEFAULT_PROFILE_NAME, DEFAULT_RULES } from "../src/lib/grading/default-rules";

const db = new PrismaClient();

type Person = { email: string; name: string; role: Role; atCenter: boolean };
type Demo = { name: string; center: string; region: string; people: Person[]; bank: string; farmers: { code: string; name: string; phone: string }[]; plan: string };

const DEMOS: Demo[] = [
  {
    name: "Demo Dairy Cooperative",
    center: "Demo Collection Center",
    region: "Kilimanjaro",
    plan: "premium",
    bank: "Demo Bank",
    people: [
      { email: "admin@maziwa.local", name: "Shop Admin", role: "ADMIN", atCenter: false },
      { email: "manager@maziwa.local", name: "Center Manager", role: "CENTER_MANAGER", atCenter: true },
      { email: "operator@maziwa.local", name: "Center Operator", role: "OPERATOR", atCenter: true },
      { email: "bank@maziwa.local", name: "Bank Officer", role: "BANK_OFFICER", atCenter: false },
    ],
    farmers: [
      { code: "FM-000001", name: "Asha Mushi", phone: "255712000101" },
      { code: "FM-000002", name: "John Kimaro", phone: "255713000102" },
      { code: "FM-000003", name: "Neema Massawe", phone: "255714000103" },
    ],
  },
  {
    name: "Kilimo Fresh Dairy",
    center: "Mbeya Highlands Center",
    region: "Mbeya",
    plan: "standard",
    bank: "Highlands Bank",
    people: [
      { email: "admin@kilimo.local", name: "Kilimo Admin", role: "ADMIN", atCenter: false },
      { email: "manager@kilimo.local", name: "Kilimo Manager", role: "CENTER_MANAGER", atCenter: true },
      { email: "operator@kilimo.local", name: "Kilimo Operator", role: "OPERATOR", atCenter: true },
    ],
    farmers: [
      { code: "FM-000001", name: "Baraka Mwakyusa", phone: "255755000201" },
      { code: "FM-000002", name: "Grace Mwakasege", phone: "255756000202" },
    ],
  },
];

async function seedShop(d: Demo, passwordHash: string) {
  const org =
    (await db.organization.findFirst({ where: { name: d.name, isPlatform: false } })) ??
    (await db.organization.create({ data: { name: d.name, plan: d.plan, status: "ACTIVE", paidUntil: new Date(Date.now() + 365 * 86_400_000) } }));
  const center =
    (await db.center.findFirst({ where: { organizationId: org.id, name: d.center } })) ??
    (await db.center.create({ data: { organizationId: org.id, name: d.center, region: d.region } }));

  for (const u of d.people) {
    await db.user.upsert({
      where: { email: u.email },
      update: { passwordHash, active: true },
      create: { email: u.email, name: u.name, role: u.role, passwordHash, organizationId: org.id, centerId: u.atCenter ? center.id : null },
    });
  }
  // Rules follow TDB GN 534/2020 (amending GN 211/2007); prices are demo values.
  if (!(await db.gradingProfile.findFirst({ where: { organizationId: org.id, active: true } }))) {
    await db.gradingProfile.create({ data: { organizationId: org.id, name: DEFAULT_PROFILE_NAME, version: 1, active: true, rules: JSON.parse(JSON.stringify(DEFAULT_RULES)) } });
  }
  if (!(await db.priceList.findFirst({ where: { organizationId: org.id, active: true } }))) {
    await db.priceList.create({
      data: {
        organizationId: org.id,
        name: "Demo prices",
        active: true,
        items: { create: Object.entries(DEFAULT_PRICES).map(([grade, pricePerLitre]) => ({ grade: grade as "GRADE_1" | "GRADE_2" | "GRADE_3", pricePerLitre })) },
      },
    });
  }
  for (const f of d.farmers) {
    if (await db.farmer.findFirst({ where: { organizationId: org.id, code: f.code } })) continue;
    await db.farmer.create({ data: { organizationId: org.id, centerId: center.id, code: f.code, fullName: f.name, phone: f.phone, consentAt: new Date(), locale: "sw" } });
  }
  // A bank so approved deliveries have somewhere to go. The key is shown ONCE, here; only its hash is stored.
  if (!(await db.bankClient.findFirst({ where: { organizationId: org.id } }))) {
    const { key, hash } = generateApiKey();
    await db.bankClient.create({ data: { organizationId: org.id, name: d.bank, apiKeyHash: hash } });
    console.log(`${d.bank} API key for "${d.name}" (copy it now, it is not shown again):\n  ${key}`);
  }
  console.log(`Seeded "${org.name}": ${d.people.length} users, ${d.farmers.length} farmers.`);
}

async function main() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 10) {
    throw new Error("Set SEED_PASSWORD to at least 10 characters.");
  }
  const passwordHash = await bcrypt.hash(password, 12);

  // The platform organisation holds no dairy data, only the people who run the platform.
  const platform =
    (await db.organization.findFirst({ where: { isPlatform: true } })) ??
    (await db.organization.create({ data: { name: "Maziwa Connect Platform", isPlatform: true } }));
  await db.user.upsert({
    where: { email: "platform@maziwa.local" },
    update: { passwordHash, active: true },
    create: { email: "platform@maziwa.local", name: "Platform Admin", role: "PLATFORM_ADMIN", passwordHash, organizationId: platform.id, centerId: null },
  });
  console.log('Seeded platform administrator "platform@maziwa.local".');

  for (const d of DEMOS) await seedShop(d, passwordHash);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

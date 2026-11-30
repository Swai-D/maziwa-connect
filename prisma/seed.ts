/**
 * Bootstrap and demo data.
 *   - one reserved PLATFORM organisation with a platform administrator (runs the shops, sees counts only)
 *   - two separate demo shops, each with its own center, users, grading rules, prices, bank and farmers,
 *     so you can show that one shop can never see the other's records.
 * Usage:  SEED_PASSWORD='a-long-password' npm run db:seed
 * Re-running is safe (matched by name / email / code). Every demo account uses SEED_PASSWORD.
 */
import { PrismaClient, type Prisma, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generateApiKey } from "../src/lib/bank/keys";
import { gradeMilk, parseRules, type Readings } from "../src/lib/grading/engine";
import { priceDelivery } from "../src/lib/pricing";
import { formatNumber, nextSequence } from "../src/lib/sequence";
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

const READINGS: Record<"G1" | "G2" | "G3" | "G4", Readings> = {
  G1: { temperature: 6.5, alcohol: "negative75", odour: "normal", appearance: "normal", density: 1.031, ph: 6.7, acidity: 0.16, fat: 3.8 },
  G2: { temperature: 7.2, alcohol: "negative72", odour: "normal", appearance: "normal", density: 1.029, ph: 6.5, acidity: 0.19, fat: 3.5 },
  G3: { temperature: 8.1, alcohol: "negative68", odour: "slight", appearance: "normal", density: 1.027, ph: 6.3, acidity: 0.21, fat: 3.3 },
  G4: { temperature: 12, alcohol: "positive68", odour: "slight", appearance: "slight", density: 1.02, ph: 6.0, acidity: 0.26, fat: 3.1 },
};
/** [farmer index, litres, readings, days ago, outcome] */
const SPECS: [number, number, keyof typeof READINGS, number, "APPROVED" | "PENDING" | "REJECT"][] = [
  [0, 42.5, "G1", 6, "APPROVED"], [1, 30, "G2", 6, "APPROVED"], [0, 45, "G1", 5, "APPROVED"], [1, 28.5, "G1", 4, "APPROVED"],
  [0, 40, "G2", 3, "APPROVED"], [1, 33, "G3", 2, "APPROVED"], [0, 44, "G1", 1, "PENDING"], [1, 31, "G2", 1, "PENDING"], [0, 25, "G4", 0, "REJECT"], [1, 36, "G1", 0, "PENDING"],
];

/** A week of deliveries through the real grading engine, so the dashboard, approvals and reports have something to show. */
async function seedDeliveries(orgId: string, centerId: string, farmerCodes: string[], operatorEmail: string, managerEmail: string) {
  if (await db.delivery.findFirst({ where: { organizationId: orgId } })) return 0;
  const [operator, manager, profile] = await Promise.all([
    db.user.findUnique({ where: { email: operatorEmail } }),
    db.user.findUnique({ where: { email: managerEmail } }),
    db.gradingProfile.findFirst({ where: { organizationId: orgId, active: true } }),
  ]);
  if (!operator || !manager || !profile) return 0;
  const farmers = await db.farmer.findMany({ where: { organizationId: orgId, code: { in: farmerCodes } }, orderBy: { code: "asc" } });
  if (!farmers.length) return 0;
  const rules = parseRules(profile.rules);
  let n = 0;
  for (const [fi, litres, key, daysAgo, outcome] of SPECS) {
    const farmer = farmers[fi % farmers.length];
    const result = gradeMilk(rules, READINGS[key]);
    const price = result.accepted ? DEFAULT_PRICES[result.grade as "GRADE_1" | "GRADE_2" | "GRADE_3"] : null;
    const total = price === null ? null : priceDelivery(litres, price);
    const status = !result.accepted ? "REJECTED" : outcome === "APPROVED" ? "APPROVED" : "PENDING_APPROVAL";
    const at = new Date(Date.now() - daysAgo * 86_400_000 - 2 * 3_600_000);
    await db.$transaction(async (tx: Prisma.TransactionClient) => {
      const number = formatNumber("DL", await nextSequence(tx, orgId, "delivery"));
      await tx.delivery.create({
        data: {
          organizationId: orgId, number, centerId, farmerId: farmer.id, recordedById: operator.id, litres,
          temperatureC: READINGS[key].temperature as number,
          measurements: JSON.parse(JSON.stringify({ readings: READINGS[key], assessment: result.assessment, limiting: result.limiting })),
          gradingProfileId: profile.id, grade: result.grade, pricePerLitre: price, totalAmount: total, status,
          rejectionReason: result.accepted ? null : "grade4", createdAt: at,
          ...(status === "APPROVED" ? { approvedById: manager.id, approvedAt: new Date(at.getTime() + 3_600_000) } : {}),
          events: {
            create: [
              { fromStatus: null, toStatus: "GRADED", actorId: operator.id, createdAt: at },
              ...(status === "REJECTED" ? [{ fromStatus: "GRADED" as const, toStatus: "REJECTED" as const, actorId: "system", note: "grade4", createdAt: at }] : [{ fromStatus: "GRADED" as const, toStatus: "PENDING_APPROVAL" as const, actorId: "system", createdAt: at }]),
              ...(status === "APPROVED" ? [{ fromStatus: "PENDING_APPROVAL" as const, toStatus: "APPROVED" as const, actorId: manager.id, createdAt: new Date(at.getTime() + 3_600_000) }] : []),
            ],
          },
        },
      });
    });
    n++;
  }
  return n;
}

const PLANS = [
  { code: "standard", name: "Standard", monthlyPrice: 50_000, annualPrice: 500_000, maxUsers: 10, maxFarmers: 500, maxCenters: 2, sortOrder: 1 },
  { code: "premium", name: "Premium", monthlyPrice: 150_000, annualPrice: 1_500_000, maxUsers: null, maxFarmers: null, maxCenters: null, sortOrder: 2 },
] as const;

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
  // One recorded subscription payment so the platform ledger and dashboard are not empty (prices as in the plans above).
  const key = `seed-${org.id}`;
  if (!(await db.subscriptionPayment.findFirst({ where: { organizationId: org.id, idempotencyKey: key } }))) {
    const plan = PLANS.find((p) => p.code === d.plan)!;
    const start = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
    const end = new Date(Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), start.getUTCDate()));
    await db.subscriptionPayment.create({
      data: { organizationId: org.id, recordedById: "seed", idempotencyKey: key, planCode: plan.code, planName: plan.name, planPrice: plan.annualPrice, discount: 0, amount: plan.annualPrice, method: "BANK_TRANSFER", reference: "DEMO-0001", months: 12, paidOn: start, periodStart: start, periodEnd: end },
    });
  }
  const mgr = d.people.find((p) => p.role === "CENTER_MANAGER")!.email;
  const op = d.people.find((p) => p.role === "OPERATOR")!.email;
  const made = await seedDeliveries(org.id, center.id, d.farmers.map((f) => f.code), op, mgr);
  console.log(`Seeded "${org.name}": ${d.people.length} users, ${d.farmers.length} farmers, ${made} deliveries.`);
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

  for (const p of PLANS) await db.subscriptionPlan.upsert({ where: { code: p.code }, update: {}, create: { ...p } });
  console.log(`Seeded ${PLANS.length} subscription plans.`);
  for (const d of DEMOS) await seedShop(d, passwordHash);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

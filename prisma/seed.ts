/**
 * Bootstrap and demo data.
 *   - one reserved PLATFORM organisation with a platform administrator (runs the shops, sees counts only)
 *   - two separate demo shops, each with its own center, users, grading rules, prices, bank and farmers,
 *     so you can show that one shop can never see the other's records.
 * Each shop also gets a year of believable activity: farmers of every kind, their animals, deliveries graded by the real
 * grading engine, approvals, bank payments, SMS, audit and bank API logs (see src/lib/demo/generate.ts).
 * Usage:  SEED_PASSWORD='a-long-password' npm run db:seed
 * Re-running is safe (matched by name / email). Every demo account uses SEED_PASSWORD.
 * A demo shop with fewer than 200 deliveries is filled; one that already has them is left alone.
 * To rebuild the demo activity from scratch (it deletes that shop's farmers, deliveries and logs):
 *   SEED_RESET=1 SEED_PASSWORD='...' npm run db:seed
 */
import { PrismaClient, type Prisma, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generateApiKey } from "../src/lib/bank/keys";
import { DEFAULT_PRICES, DEFAULT_PROFILE_NAME, DEFAULT_RULES } from "../src/lib/grading/default-rules";
import { seedBlocked } from "../src/lib/security/seed-guard";
import { DEFAULT_MIX, generateDemo, SMALL_MIX, type PersonaKey } from "../src/lib/demo/generate";

const db = new PrismaClient();

type Person = { email: string; name: string; role: Role; atCenter: boolean };
type Demo = { name: string; center: string; region: string; people: Person[]; bank: string; mix: Record<PersonaKey, number>; plan: string };

const DEMOS: Demo[] = [
  {
    name: "Demo Dairy Cooperative",
    center: "Demo Collection Center",
    region: "Kilimanjaro",
    plan: "premium",
    bank: "Demo Bank",
    people: [
      { email: "admin@agrismart.local", name: "Shop Admin", role: "ADMIN", atCenter: false },
      { email: "manager@agrismart.local", name: "Center Manager", role: "CENTER_MANAGER", atCenter: true },
      { email: "operator@agrismart.local", name: "Center Operator", role: "OPERATOR", atCenter: true },
      { email: "bank@agrismart.local", name: "Bank Officer", role: "BANK_OFFICER", atCenter: false },
    ],
    mix: DEFAULT_MIX,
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
    mix: SMALL_MIX,
  },
];

const CHUNK = 2000;
async function insertAll<T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += CHUNK) await write(rows.slice(i, i + CHUNK));
}

/** Everything a shop's staff created: farmers, animals, deliveries and what followed. Users, rules, prices and the bank stay. */
async function wipeDairyData(orgId: string) {
  await db.$transaction([
    db.receipt.deleteMany({ where: { organizationId: orgId } }),
    db.farmerStatement.deleteMany({ where: { organizationId: orgId } }),
    db.smsMessage.deleteMany({ where: { organizationId: orgId } }),
    db.paymentRequest.deleteMany({ where: { delivery: { organizationId: orgId } } }),
    db.deliveryEvent.deleteMany({ where: { delivery: { organizationId: orgId } } }),
    db.delivery.deleteMany({ where: { organizationId: orgId } }),
    db.animal.deleteMany({ where: { organizationId: orgId } }),
    db.farmer.deleteMany({ where: { organizationId: orgId } }),
    db.bankApiLog.deleteMany({ where: { organizationId: orgId } }),
    db.auditLog.deleteMany({ where: { organizationId: orgId } }),
    db.documentSequence.deleteMany({ where: { organizationId: orgId, key: { in: ["farmer", "delivery", "receipt", "statement"] } } }),
  ]);
}

/** A year of believable activity, built by src/lib/demo/generate.ts and written in chunks. */
async function seedActivity(d: Demo, orgId: string, centerId: string) {
  const existing = await db.delivery.count({ where: { organizationId: orgId } });
  if (existing >= 200 && process.env.SEED_RESET !== "1") {
    console.log(`  "${d.name}" already has ${existing} deliveries: left as it is (SEED_RESET=1 rebuilds it).`);
    return;
  }
  const [operator, manager, profile, bank] = await Promise.all([
    db.user.findUnique({ where: { email: d.people.find((p) => p.role === "OPERATOR")!.email } }),
    db.user.findUnique({ where: { email: d.people.find((p) => p.role === "CENTER_MANAGER")!.email } }),
    db.gradingProfile.findFirst({ where: { organizationId: orgId, active: true } }),
    db.bankClient.findFirst({ where: { organizationId: orgId } }),
  ]);
  if (!operator || !manager || !profile || !bank) throw new Error(`"${d.name}" is missing its operator, manager, grading rules or bank.`);

  const started = Date.now();
  await wipeDairyData(orgId);
  const slug = orgId.slice(-6);
  const plan = generateDemo({
    now: new Date(),
    mix: d.mix,
    refs: { organizationId: orgId, centerId, operatorId: operator.id, managerId: manager.id, bankClientId: bank.id, gradingProfileId: profile.id, idPrefix: `demo${slug}` },
  });

  await insertAll(plan.farmers, (c) =>
    db.farmer.createMany({ data: c.map((f) => ({ id: f.id, organizationId: orgId, centerId, code: f.code, fullName: f.fullName, phone: f.phone, locale: f.locale, payoutChannel: f.payoutChannel, consentAt: f.consentAt, creditConsentAt: f.creditConsentAt, insuranceConsentAt: f.insuranceConsentAt, analysisConsentAt: f.analysisConsentAt, createdAt: f.createdAt })) }),
  );
  await insertAll(plan.animals, (c) =>
    db.animal.createMany({ data: c.map((a) => ({ id: a.id, organizationId: orgId, farmerId: a.farmerId, tag: a.tag, sex: a.sex, breed: a.breed, birthDate: a.birthDate, status: a.status, lastVaccinatedAt: a.lastVaccinatedAt })) }),
  );
  const lastEvent = new Map<string, Date>();
  for (const e of plan.events) lastEvent.set(e.deliveryId, e.createdAt);
  await insertAll(plan.deliveries, (c) =>
    db.delivery.createMany({
      data: c.map((x) => ({
        id: x.id, organizationId: orgId, number: x.number, trackingCode: x.trackingCode, centerId, farmerId: x.farmerId, recordedById: operator.id, litres: x.litres, temperatureC: x.temperatureC,
        measurements: x.measurements as Prisma.InputJsonValue, gradingProfileId: profile.id, grade: x.grade, pricePerLitre: x.pricePerLitre, totalAmount: x.totalAmount,
        status: x.status as never, rejectionReason: x.rejectionReason, approvedById: x.approvedById, approvedAt: x.approvedAt, createdAt: x.createdAt, updatedAt: lastEvent.get(x.id) ?? x.createdAt,
      })),
    }),
  );
  await insertAll(plan.events, (c) =>
    db.deliveryEvent.createMany({ data: c.map((e) => ({ deliveryId: e.deliveryId, fromStatus: e.fromStatus as never, toStatus: e.toStatus as never, actorId: e.actorId, note: e.note, createdAt: e.createdAt })) }),
  );
  await insertAll(plan.payments, (c) =>
    db.paymentRequest.createMany({ data: c.map((p) => ({ id: p.id, deliveryId: p.deliveryId, bankClientId: bank.id, amount: p.amount, channel: p.channel, status: p.status, bankReference: p.bankReference, failureReason: p.failureReason, sentAt: p.sentAt, decidedAt: p.decidedAt, paidAt: p.paidAt })) }),
  );
  await insertAll(plan.sms, (c) =>
    db.smsMessage.createMany({ data: c.map((m) => ({ id: m.id, organizationId: orgId, deliveryId: m.deliveryId, toPhone: m.toPhone, body: m.body, status: m.status, providerMessageId: m.providerMessageId, reference: m.reference, error: m.error, createdAt: m.createdAt, sentAt: m.sentAt })) }),
  );
  await insertAll(plan.audits, (c) =>
    db.auditLog.createMany({ data: c.map((a) => ({ organizationId: orgId, actorId: a.actorId, action: a.action, entity: a.entity, entityId: a.entityId, label: a.label, meta: a.meta === null ? undefined : (a.meta as Prisma.InputJsonValue), createdAt: a.createdAt })) }),
  );
  await insertAll(plan.apiLogs, (c) =>
    db.bankApiLog.createMany({ data: c.map((l) => ({ organizationId: orgId, bankClientId: bank.id, direction: "IN", method: l.method, path: l.path, status: l.status, ok: l.ok, durationMs: l.durationMs, ip: l.ip, note: l.note, createdAt: l.createdAt })) }),
  );
  // the app carries on numbering from here
  for (const [key, lastValue] of [["farmer", plan.lastFarmerNumber], ["delivery", plan.lastDeliveryNumber]] as const) {
    await db.documentSequence.upsert({ where: { organizationId_key: { organizationId: orgId, key } }, create: { organizationId: orgId, key, lastValue }, update: { lastValue } });
  }
  console.log(
    `  "${d.name}": ${plan.farmers.length} farmers, ${plan.animals.length} animals, ${plan.deliveries.length} deliveries, ${plan.events.length} status changes, ${plan.payments.length} payments, ${plan.sms.length} SMS, ${plan.audits.length} log lines, ${plan.apiLogs.length} bank API calls in ${((Date.now() - started) / 1000).toFixed(1)}s.`,
  );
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
    // Email is globally unique and the session's organizationId is read from this row, so a demo
    // account left behind in another shop (older local data) must be moved here, not just re-hashed.
    await db.user.upsert({
      where: { email: u.email },
      update: { name: u.name, role: u.role, passwordHash, active: true, organizationId: org.id, centerId: u.atCenter ? center.id : null },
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
  console.log(`Seeded "${org.name}": ${d.people.length} users, rules, prices, bank.`);
  await seedActivity(d, org.id, center.id);
}

async function main() {
  const blocked = seedBlocked(process.env);
  if (blocked) throw new Error(blocked);
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 10) {
    throw new Error("Set SEED_PASSWORD to at least 10 characters.");
  }
  const passwordHash = await bcrypt.hash(password, 12);

  // The platform organisation holds no dairy data, only the people who run the platform.
  const platform =
    (await db.organization.findFirst({ where: { isPlatform: true } })) ??
    (await db.organization.create({ data: { name: "Agrismart Platform", isPlatform: true } }));
  if (platform.name !== "Agrismart Platform") await db.organization.update({ where: { id: platform.id }, data: { name: "Agrismart Platform" } });
  // The product was first called Maziwa Connect: switch off its old demo sign-ins so nobody uses a stale account.
  const legacy = await db.user.updateMany({ where: { email: { endsWith: "@maziwa.local" } }, data: { active: false } });
  if (legacy.count) console.log(`Switched off ${legacy.count} old demo account(s) (@maziwa.local). The demo accounts now end in @agrismart.local.`);
  await db.user.upsert({
    where: { email: "platform@agrismart.local" },
    update: { passwordHash, active: true },
    create: { email: "platform@agrismart.local", name: "Platform Admin", role: "PLATFORM_ADMIN", passwordHash, organizationId: platform.id, centerId: null },
  });
  console.log('Seeded platform administrator "platform@agrismart.local".');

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

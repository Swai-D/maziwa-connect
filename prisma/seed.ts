/**
 * Minimal bootstrap data so you can sign in: one organisation, one center and one user per role.
 * Usage:  SEED_PASSWORD='a-long-password' npm run db:seed
 * Re-running is safe (users are matched by email). Richer demo data arrives in PR 10.
 */
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";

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
  console.log(`Seeded ${USERS.length} users for "${org.name}".`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());

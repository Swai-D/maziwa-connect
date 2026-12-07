/**
 * Switches off two-step verification for one person, from the server, when nobody in their shop can do it (for example the only
 * platform admin lost their phone and recovery codes). It needs access to the database, which is the point: only someone who runs
 * the system can use it.
 *
 *   npm run mfa:reset -- person@example.com
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email.includes("@")) throw new Error("Usage: npm run mfa:reset -- person@example.com");
  const user = await db.user.findUnique({ where: { email }, select: { id: true, organizationId: true, role: true } });
  if (!user) throw new Error(`No user with the email ${email}`);
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, sessionVersion: { increment: 1 } } }),
    db.recoveryCode.deleteMany({ where: { userId: user.id } }),
    db.auditLog.create({ data: { organizationId: user.organizationId, actorId: "system", action: "MFA_RESET", entity: "User", entityId: user.id, label: "reset from the server" } }),
  ]);
  console.log(`Two-step verification switched off for ${email}. They set it up again at their next sign-in.`);
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); }).finally(() => db.$disconnect());

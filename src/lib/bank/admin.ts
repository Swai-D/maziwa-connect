"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { encrypt } from "@/lib/crypto";
import type { Key } from "@/i18n";
import { generateApiKey } from "./keys";
import { webhookUrlOk } from "./webhook";

/** Managing the banks that may use the API. Administrators only; the secrets are shown once and never stored in
 *  readable form or written to the audit log. */
const E = {
  role: "bankApi.err.role",
  name: "bankApi.err.name",
  url: "bankApi.err.url",
  notFound: "bankApi.err.notFound",
  server: "bankApi.err.server",
} as const satisfies Record<string, Key>;

export type AdminResult = { ok: true; apiKey?: string; webhookSecret?: string } | { ok: false; error: Key };

const newSecret = () => `whsec_${randomBytes(24).toString("base64url")}`;

async function admin() {
  const session = await requireSection("bank-api");
  return session.role === "ADMIN" ? session : null;
}

async function own(organizationId: string, id: unknown) {
  if (typeof id !== "string" || !id) return null;
  return (await db.bankClient.findFirst({ where: { id, organizationId }, select: { id: true, name: true, active: true, webhookUrl: true, webhookSecretEnc: true } })) as {
    id: string;
    name: string;
    active: boolean;
    webhookUrl: string | null;
    webhookSecretEnc: string | null;
  } | null;
}

export async function createBankClient(name: unknown): Promise<AdminResult> {
  const session = await admin();
  if (!session) return { ok: false, error: E.role };
  const clean = typeof name === "string" ? name.trim() : "";
  if (clean.length < 2 || clean.length > 60) return { ok: false, error: E.name };
  try {
    const { key, hash } = keyPair();
    await db.$transaction(async (tx: Tx) => {
      const c = (await tx.bankClient.create({ data: { organizationId: session.organizationId, name: clean, apiKeyHash: hash }, select: { id: true } })) as { id: string };
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "BANK_CLIENT_CREATE", entity: "BankClient", entityId: c.id, label: clean, changes: {} });
    });
    revalidatePath("/bank-api");
    return { ok: true, apiKey: key };
  } catch (e) {
    console.error("Create bank failed:", e);
    return { ok: false, error: E.server };
  }
}

function keyPair() {
  const g = generateApiKey() as { key: string; hash: string };
  return g;
}

export async function rotateApiKey(id: unknown): Promise<AdminResult> {
  const session = await admin();
  if (!session) return { ok: false, error: E.role };
  try {
    const c = await own(session.organizationId, id);
    if (!c) return { ok: false, error: E.notFound };
    const { key, hash } = keyPair();
    await db.$transaction(async (tx: Tx) => {
      await tx.bankClient.updateMany({ where: { id: c.id, organizationId: session.organizationId }, data: { apiKeyHash: hash } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "BANK_KEY_ROTATE", entity: "BankClient", entityId: c.id, label: c.name, changes: {} });
    });
    revalidatePath("/bank-api");
    return { ok: true, apiKey: key };
  } catch (e) {
    console.error("Rotate key failed:", e);
    return { ok: false, error: E.server };
  }
}

/** Set (or clear, with an empty address) the webhook. A signing secret is made the first time, or on request. */
export async function saveWebhook(id: unknown, url: unknown, newSecretPlease: unknown): Promise<AdminResult> {
  const session = await admin();
  if (!session) return { ok: false, error: E.role };
  const address = typeof url === "string" ? url.trim() : "";
  if (address && !webhookUrlOk(address, process.env.NODE_ENV === "production")) return { ok: false, error: E.url };
  try {
    const c = await own(session.organizationId, id);
    if (!c) return { ok: false, error: E.notFound };
    const secret = address && (newSecretPlease === true || !c.webhookSecretEnc) ? newSecret() : null;
    await db.$transaction(async (tx: Tx) => {
      await tx.bankClient.updateMany({
        where: { id: c.id, organizationId: session.organizationId },
        data: address ? { webhookUrl: address, ...(secret ? { webhookSecretEnc: encrypt(secret) } : {}) } : { webhookUrl: null, webhookSecretEnc: null },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "BANK_WEBHOOK_SAVE",
        entity: "BankClient",
        entityId: c.id,
        label: c.name,
        changes: { webhookUrl: { old: c.webhookUrl, new: address || null }, ...(secret ? { signingSecret: { old: "••••", new: "renewed" } } : {}) },
      });
    });
    revalidatePath("/bank-api");
    return { ok: true, ...(secret ? { webhookSecret: secret } : {}) };
  } catch (e) {
    console.error("Save webhook failed:", e);
    return { ok: false, error: E.server };
  }
}

export async function setBankActive(id: unknown, active: unknown): Promise<AdminResult> {
  const session = await admin();
  if (!session) return { ok: false, error: E.role };
  try {
    const c = await own(session.organizationId, id);
    if (!c) return { ok: false, error: E.notFound };
    const on = active === true;
    await db.$transaction(async (tx: Tx) => {
      await tx.bankClient.updateMany({ where: { id: c.id, organizationId: session.organizationId }, data: { active: on } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: on ? "BANK_CLIENT_ENABLE" : "BANK_CLIENT_DISABLE", entity: "BankClient", entityId: c.id, label: c.name, changes: {} });
    });
    revalidatePath("/bank-api");
    return { ok: true };
  } catch (e) {
    console.error("Set bank active failed:", e);
    return { ok: false, error: E.server };
  }
}

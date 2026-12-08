import { mfaRequiredFor } from "./mfa";

/**
 * Steps a signed-in person must finish before anything else, and where each is done. Pure, so that no combination can send
 * someone round in a circle: the pages that finish a step must accept every state that sends people to them.
 */
export type Gate = { mustChangePassword: boolean; totpEnabledAt: Date | null; role: string };
export type GateOptions = { allowPasswordChange?: boolean; allowMfaSetup?: boolean };

export const PASSWORD_PAGE = "/account/password";
export const SECURITY_PAGE = "/account/security";

/** Where to send the person, or null when they may carry on. */
export function gateFor(g: Gate, opts: GateOptions = {}, env?: Record<string, string | undefined>): string | null {
  if (g.mustChangePassword && !opts.allowPasswordChange) return PASSWORD_PAGE;
  if (mfaRequiredFor(g.role, env) && !g.totpEnabledAt && !opts.allowMfaSetup) return SECURITY_PAGE;
  return null;
}

/** What each page that finishes a step lets through. The password page must also let the security step wait: password comes first. */
export const PAGE_OPTIONS: Record<string, GateOptions> = {
  [PASSWORD_PAGE]: { allowPasswordChange: true, allowMfaSetup: true },
  [SECURITY_PAGE]: { allowMfaSetup: true },
};

/**
 * The demo seed creates accounts with a shared password, including a platform administrator.
 * It must never run against a live database by accident.
 */
export function seedBlocked(env: Record<string, string | undefined>): string | null {
  const live = env.NODE_ENV === "production" || env.RAILWAY_ENVIRONMENT_NAME === "production";
  if (live && env.SEED_ALLOW_PRODUCTION !== "yes-i-understand") {
    return "Refusing to seed a production database: it would create demo accounts with a shared password. If you really mean it, set SEED_ALLOW_PRODUCTION=yes-i-understand.";
  }
  return null;
}

/** A connection URL as the PG* environment variables that pg_dump, pg_restore and psql read, so the password never appears in a command line. */
export function pgEnv(url: string): Record<string, string> {
  const u = new URL(url);
  if (u.protocol !== "postgresql:" && u.protocol !== "postgres:") throw new Error("Database URL must start with postgresql://");
  const env: Record<string, string> = {};
  const host = u.searchParams.get("host") || u.hostname;
  if (host) env.PGHOST = host;
  const port = u.searchParams.get("port") || u.port;
  if (port) env.PGPORT = port;
  const user = u.username ? decodeURIComponent(u.username) : u.searchParams.get("user");
  if (user) env.PGUSER = user;
  const pass = u.password ? decodeURIComponent(u.password) : u.searchParams.get("password");
  if (pass) env.PGPASSWORD = pass;
  const db = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (db) env.PGDATABASE = db;
  const ssl = u.searchParams.get("sslmode");
  if (ssl) env.PGSSLMODE = ssl;
  return env;
}

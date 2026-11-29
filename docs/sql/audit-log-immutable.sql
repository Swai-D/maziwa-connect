-- Makes the audit log append-only at the database level: even a bug or a mistaken query cannot
-- edit or delete a log entry. Run ONCE after `npm run db:migrate` (psql "$DATABASE_URL" -f this file).
-- To undo (for example during development):  DROP TRIGGER audit_log_no_change ON "AuditLog";

CREATE OR REPLACE FUNCTION audit_log_block_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only (% blocked)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_no_change ON "AuditLog";
CREATE TRIGGER audit_log_no_change
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION audit_log_block_change();

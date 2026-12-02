-- Central, privacy-safe source of data for analysis and model training.
--
-- Everything an analyst may read lives in the "analytics" schema as VIEWS that
--   * replace shops, centers and farmers with one-way codes (salted SHA-256, salt kept in a table nobody else can read),
--   * leave out names, phone numbers, payout details, user ids, delivery numbers and free-text notes,
--   * round dates to the day (deliveries) or month (everything else),
--   * include only farmers who have given consent ("consentAt" is set).
-- Analysts connect with a read-only login that is a member of analytics_ro and can see nothing else.
-- See docs/DATA_GOVERNANCE.md.

CREATE SCHEMA IF NOT EXISTS analytics;

CREATE TABLE IF NOT EXISTS analytics.salt (
    "id" BOOLEAN PRIMARY KEY DEFAULT true CHECK ("id"),
    "value" TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
INSERT INTO analytics.salt ("id") VALUES (true) ON CONFLICT DO NOTHING;
REVOKE ALL ON analytics.salt FROM PUBLIC;

-- Codes are computed inside each view from the salt, which only the view owner can read. There is deliberately no callable function:
-- analysts could use one to test guesses of real ids against the codes.

CREATE OR REPLACE VIEW analytics.farmers WITH (security_barrier = true) AS
SELECT
    left(encode(sha256(convert_to(f."organizationId" || s."value", 'UTF8')), 'hex'), 20) AS shop_code,
    left(encode(sha256(convert_to(f."centerId" || s."value", 'UTF8')), 'hex'), 20) AS center_code,
    left(encode(sha256(convert_to(f.id || s."value", 'UTF8')), 'hex'), 20) AS farmer_code,
    (date_trunc('month', f."createdAt" AT TIME ZONE 'Africa/Dar_es_Salaam'))::date AS joined_month,
    f.locale AS language
FROM "Farmer" f
CROSS JOIN analytics.salt s
WHERE f."consentAt" IS NOT NULL;

CREATE OR REPLACE VIEW analytics.deliveries WITH (security_barrier = true) AS
SELECT
    left(encode(sha256(convert_to(d."organizationId" || s."value", 'UTF8')), 'hex'), 20) AS shop_code,
    left(encode(sha256(convert_to(d."centerId" || s."value", 'UTF8')), 'hex'), 20) AS center_code,
    left(encode(sha256(convert_to(d."farmerId" || s."value", 'UTF8')), 'hex'), 20) AS farmer_code,
    (d."createdAt" AT TIME ZONE 'Africa/Dar_es_Salaam')::date AS day,
    d.litres,
    d."temperatureC" AS temperature_c,
    d.measurements,
    d.grade::text AS grade,
    d."pricePerLitre" AS price_per_litre,
    d."totalAmount" AS total_amount,
    d.status::text AS status
FROM "Delivery" d
JOIN "Farmer" f ON f.id = d."farmerId"
CROSS JOIN analytics.salt s
WHERE f."consentAt" IS NOT NULL;

CREATE OR REPLACE VIEW analytics.herd WITH (security_barrier = true) AS
SELECT
    left(encode(sha256(convert_to(a."organizationId" || s."value", 'UTF8')), 'hex'), 20) AS shop_code,
    left(encode(sha256(convert_to(a."farmerId" || s."value", 'UTF8')), 'hex'), 20) AS farmer_code,
    a.sex::text AS sex,
    a.breed,
    (date_trunc('month', a."birthDate"))::date AS birth_month,
    a.status::text AS status,
    (date_trunc('month', a."lastVaccinatedAt"))::date AS last_vaccinated_month
FROM "Animal" a
JOIN "Farmer" f ON f.id = a."farmerId"
CROSS JOIN analytics.salt s
WHERE f."consentAt" IS NOT NULL;

-- The read-only role. Some hosts do not let migrations create roles: then this prints a notice and the role is created by hand (docs/DATA_GOVERNANCE.md).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'analytics_ro') THEN
        CREATE ROLE analytics_ro NOLOGIN;
    END IF;
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'analytics_ro was not created (no CREATEROLE). Create it by hand and grant the views to it.';
END $$;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'analytics_ro') THEN
        GRANT USAGE ON SCHEMA analytics TO analytics_ro;
        GRANT SELECT ON analytics.farmers, analytics.deliveries, analytics.herd TO analytics_ro;
    END IF;
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'Could not grant the analytics views to analytics_ro. Grant them by hand.';
END $$;

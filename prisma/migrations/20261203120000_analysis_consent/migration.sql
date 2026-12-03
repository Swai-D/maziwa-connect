-- A separate consent for analysis and model improvement.
--
-- Until now the analytics views included every farmer who had agreed to payments and statements ("consentAt").
-- That consent is for paying the farmer, not for analysis, so the views now use their own consent, "analysisConsentAt".
-- Nobody is switched on automatically: every existing farmer starts with no analysis consent, so the views are empty
-- until a shop records the consent, farmer by farmer. Withdrawing the consent removes the farmer from the views at once.
-- The views keep everything else (one-way codes, no names or phone numbers, rounded dates, security_barrier) and
-- their grants to analytics_ro, because CREATE OR REPLACE VIEW does not change grants. See docs/DATA_GOVERNANCE.md.

ALTER TABLE "Farmer" ADD COLUMN IF NOT EXISTS "analysisConsentAt" TIMESTAMP(3);

CREATE OR REPLACE VIEW analytics.farmers WITH (security_barrier = true) AS
SELECT
    left(encode(sha256(convert_to(f."organizationId" || s."value", 'UTF8')), 'hex'), 20) AS shop_code,
    left(encode(sha256(convert_to(f."centerId" || s."value", 'UTF8')), 'hex'), 20) AS center_code,
    left(encode(sha256(convert_to(f.id || s."value", 'UTF8')), 'hex'), 20) AS farmer_code,
    (date_trunc('month', f."createdAt" AT TIME ZONE 'Africa/Dar_es_Salaam'))::date AS joined_month,
    f.locale AS language
FROM "Farmer" f
CROSS JOIN analytics.salt s
WHERE f."analysisConsentAt" IS NOT NULL;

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
WHERE f."analysisConsentAt" IS NOT NULL;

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
WHERE f."analysisConsentAt" IS NOT NULL;

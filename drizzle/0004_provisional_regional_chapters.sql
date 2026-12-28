INSERT INTO "chapters" ("region_id", "code", "name", "description")
SELECT
  "regions"."id",
  'RPH-' || "regions"."code",
  'REACT Philippines - ' || "regions"."name" || ' (Provisional)',
  'Provisional regional signup chapter. Local chapter details and coordinators have not been verified.'
FROM "regions"
WHERE "regions"."active" = true
ON CONFLICT ("region_id", "code") DO NOTHING;

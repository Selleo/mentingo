UPDATE "live_creator_sessions"
SET "baseline" = jsonb_set("baseline", '{projectedItems}', ("baseline"->>'projectedItems')::jsonb)
WHERE jsonb_typeof("baseline"->'projectedItems') = 'string'
  AND ("baseline"->>'projectedItems') IS JSON ARRAY;

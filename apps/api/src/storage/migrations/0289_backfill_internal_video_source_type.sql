-- Marks videos uploaded to Mentingo as internal in saved lesson, news and article HTML.
--
-- Older video nodes have no data-source-type, so the editor read them as external and saved that
-- back. The editor offers captions only for internal videos.
--
-- A node changes only when its URL points to a video resource of the same tenant. Its provider is
-- taken from that resource. YouTube, Vimeo and other embeds stay as they are.

CREATE OR REPLACE FUNCTION pg_temp.mark_internal_videos(content text, content_tenant_id uuid)
  RETURNS text
  LANGUAGE plpgsql
  STABLE
AS
$$
DECLARE
  result text := content;
  video_tag text;
  video_resource_id uuid;
  video_provider text;
BEGIN
  FOR video_tag IN
    SELECT DISTINCT found.match[1]
    FROM regexp_matches(
      content,
      '(<(?:div|a)\s(?:[^>"'']|"[^"]*"|''[^'']*'')*>)',
      'gi'
    ) AS found(match)
    WHERE found.match[1] ~* '\sdata-node-type\s*=\s*["'']video["'']'
      AND found.match[1] !~* '\sdata-source-type\s*=\s*["'']internal["'']'
  LOOP
    video_resource_id := (regexp_match(
      video_tag,
      '\sdata-src\s*=\s*["''][^"'']*/api/(lesson|news|articles)/\1-resource/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})["''?#]',
      'i'
    ))[2]::uuid;

    SELECT CASE WHEN resources.reference LIKE 'bunny-%' THEN 'bunny' ELSE 'self' END
    INTO video_provider
    FROM resources
    WHERE resources.id = video_resource_id
      AND resources.tenant_id = content_tenant_id
      AND resources.content_type LIKE 'video/%';

    CONTINUE WHEN NOT FOUND;

    result := replace(
      result,
      video_tag,
      regexp_replace(
        regexp_replace(
          video_tag,
          '\sdata-(?:source-type|provider)\s*=\s*(?:"[^"]*"|''[^'']*'')',
          '',
          'gi'
        ),
        '(\sdata-node-type\s*=\s*["'']video["''])',
        '\1 data-source-type="internal" data-provider="' || video_provider || '"',
        'i'
      )
    );
  END LOOP;

  RETURN result;
END;
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION pg_temp.mark_internal_videos_in_translations(
  translations jsonb,
  content_tenant_id uuid
)
  RETURNS jsonb
  LANGUAGE sql
  STABLE
AS
$$
  SELECT jsonb_object_agg(
    entry.key,
    CASE
      WHEN jsonb_typeof(entry.value) = 'string'
        THEN to_jsonb(pg_temp.mark_internal_videos(entry.value #>> '{}', content_tenant_id))
      ELSE entry.value
    END
  )
  FROM jsonb_each(translations) AS entry(key, value);
$$;
--> statement-breakpoint

WITH repaired AS MATERIALIZED (
  SELECT id, pg_temp.mark_internal_videos_in_translations(description, tenant_id) AS description
  FROM lessons
  WHERE jsonb_typeof(description) = 'object'
    AND description::text LIKE '%data-node-type%'
    AND description::text LIKE '%-resource/%'
)
UPDATE lessons
SET description = repaired.description
FROM repaired
WHERE lessons.id = repaired.id
  AND lessons.description IS DISTINCT FROM repaired.description;
--> statement-breakpoint

WITH repaired AS MATERIALIZED (
  SELECT id, pg_temp.mark_internal_videos_in_translations(content, tenant_id) AS content
  FROM news
  WHERE jsonb_typeof(content) = 'object'
    AND content::text LIKE '%data-node-type%'
    AND content::text LIKE '%-resource/%'
)
UPDATE news
SET content = repaired.content
FROM repaired
WHERE news.id = repaired.id
  AND news.content IS DISTINCT FROM repaired.content;
--> statement-breakpoint

WITH repaired AS MATERIALIZED (
  SELECT id, pg_temp.mark_internal_videos_in_translations(content, tenant_id) AS content
  FROM articles
  WHERE jsonb_typeof(content) = 'object'
    AND content::text LIKE '%data-node-type%'
    AND content::text LIKE '%-resource/%'
)
UPDATE articles
SET content = repaired.content
FROM repaired
WHERE articles.id = repaired.id
  AND articles.content IS DISTINCT FROM repaired.content;

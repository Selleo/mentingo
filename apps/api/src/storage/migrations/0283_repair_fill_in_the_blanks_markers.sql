-- Custom SQL migration file, put you code below! --

-- Repairs fill-in-the-blanks markers (`<blank-answer-ID>`) that point at another question's blank.
--
-- Why they exist: before the copy fix, copying a course rewrote only the first marker of each
-- prompt, so the other markers kept the IDs of the source course's blanks.
--
-- How a stale marker is repaired:
--   * A copy creates each blank as uuidv5(source blank ID, target course ID), so the right blank can
--     be computed: uuidv5(marker, this course) when the course was copied once, or
--     uuidv5(uuidv5(marker, middle course), this course) when it was copied from a copy.
--   * A marker that still has no exact match gets the blank the quiz already shows learners for it
--     (the runtime's normalizeBlankPromptMarkers), so learners see no change for it.
--   * Descriptions of these questions are shown nowhere; a broken one becomes the repaired prompt,
--     as the editor writes on its next save.
--

-- Step 1. Helper: SHA-1, needed for uuidv5 (Postgres has it only through the pgcrypto extension).
CREATE OR REPLACE FUNCTION pg_temp.blank_marker_repair_sha1(message bytea)
  RETURNS bytea
  LANGUAGE plpgsql
  IMMUTABLE
AS
$$
DECLARE
  word_mask CONSTANT bigint := 4294967295;
  padded            bytea   := message || '\x80'::bytea;
  digest_0          bigint  := 1732584193;
  digest_1          bigint  := 4023233417;
  digest_2          bigint  := 2562383102;
  digest_3          bigint  := 271733878;
  digest_4          bigint  := 3285377520;
  words             bigint[];
  work_a            bigint;
  work_b            bigint;
  work_c            bigint;
  work_d            bigint;
  work_e            bigint;
  next_a            bigint;
  mixed_word        bigint;
  round_function    bigint;
  round_constant    bigint;
  chunk_start       integer;
  word_index        integer;
  byte_offset       integer;
BEGIN
  WHILE length(padded) % 64 <> 56 LOOP
    padded := padded || '\x00'::bytea;
  END LOOP;
  padded := padded || int8send(length(message)::bigint * 8);

  FOR chunk_start IN 0 .. length(padded) - 1 BY 64 LOOP
    words := array_fill(0::bigint, ARRAY [80]);

    FOR word_index IN 0 .. 15 LOOP
      byte_offset := chunk_start + word_index * 4;
      words[word_index + 1] := (get_byte(padded, byte_offset)::bigint << 24)
        | (get_byte(padded, byte_offset + 1)::bigint << 16)
        | (get_byte(padded, byte_offset + 2)::bigint << 8)
        | get_byte(padded, byte_offset + 3)::bigint;
    END LOOP;

    FOR word_index IN 16 .. 79 LOOP
      mixed_word := words[word_index - 2] # words[word_index - 7] # words[word_index - 13]
        # words[word_index - 15];
      words[word_index + 1] := ((mixed_word << 1) | (mixed_word >> 31)) & word_mask;
    END LOOP;

    work_a := digest_0;
    work_b := digest_1;
    work_c := digest_2;
    work_d := digest_3;
    work_e := digest_4;

    FOR word_index IN 0 .. 79 LOOP
      IF word_index < 20 THEN
        round_function := (work_b & work_c) | ((work_b # word_mask) & work_d);
        round_constant := 1518500249;
      ELSIF word_index < 40 THEN
        round_function := work_b # work_c # work_d;
        round_constant := 1859775393;
      ELSIF word_index < 60 THEN
        round_function := (work_b & work_c) | (work_b & work_d) | (work_c & work_d);
        round_constant := 2400959708;
      ELSE
        round_function := work_b # work_c # work_d;
        round_constant := 3395469782;
      END IF;

      next_a := ((((work_a << 5) | (work_a >> 27)) & word_mask) + round_function + work_e
        + round_constant + words[word_index + 1]) & word_mask;
      work_e := work_d;
      work_d := work_c;
      work_c := ((work_b << 30) | (work_b >> 2)) & word_mask;
      work_b := work_a;
      work_a := next_a;
    END LOOP;

    digest_0 := (digest_0 + work_a) & word_mask;
    digest_1 := (digest_1 + work_b) & word_mask;
    digest_2 := (digest_2 + work_c) & word_mask;
    digest_3 := (digest_3 + work_d) & word_mask;
    digest_4 := (digest_4 + work_e) & word_mask;
  END LOOP;

  RETURN substring(int8send(digest_0) FROM 5)
    || substring(int8send(digest_1) FROM 5)
    || substring(int8send(digest_2) FROM 5)
    || substring(int8send(digest_3) FROM 5)
    || substring(int8send(digest_4) FROM 5);
END;
$$;
--> statement-breakpoint

-- Step 2. Helper: uuidv5, the same as the `uuid` package's v5(name, namespace) used by copies.
CREATE OR REPLACE FUNCTION pg_temp.blank_marker_repair_uuid_v5(name text, namespace uuid)
  RETURNS uuid
  LANGUAGE plpgsql
  IMMUTABLE
AS
$$
DECLARE
  hashed bytea := substring(
    pg_temp.blank_marker_repair_sha1(uuid_send(namespace) || convert_to(name, 'UTF8'))
    FROM 1 FOR 16
  );
BEGIN
  hashed := set_byte(hashed, 6, (get_byte(hashed, 6) & 15) | 80);
  hashed := set_byte(hashed, 8, (get_byte(hashed, 8) & 63) | 128);

  RETURN encode(hashed, 'hex')::uuid;
END;
$$;
--> statement-breakpoint

-- Step 3. Helper: points one marker, opening and closing tag, at another blank.
CREATE OR REPLACE FUNCTION pg_temp.blank_marker_repair_replace_marker(
  content text,
  marker_id text,
  blank_id text
)
  RETURNS text
  LANGUAGE sql
  IMMUTABLE
AS
$$
SELECT replace(
  replace(content, '<blank-answer-' || marker_id || '>', '<blank-answer-' || blank_id || '>'),
  '</blank-answer-' || marker_id || '>',
  '</blank-answer-' || blank_id || '>'
);
$$;
--> statement-breakpoint

-- Step 4. Helper: applies the exact repairs (marker ID -> blank ID) to one text, skipping a blank
-- the text already uses.
CREATE OR REPLACE FUNCTION pg_temp.blank_marker_repair_apply_exact(
  content text,
  exact_blank_ids jsonb
)
  RETURNS text
  LANGUAGE plpgsql
  IMMUTABLE
AS
$$
DECLARE
  repaired  text := content;
  marker_id text;
  blank_id  text;
BEGIN
  FOR marker_id, blank_id IN SELECT key, value FROM jsonb_each_text(exact_blank_ids) LOOP
    IF strpos(repaired, '<blank-answer-' || blank_id || '>') = 0 THEN
      repaired := pg_temp.blank_marker_repair_replace_marker(repaired, marker_id, blank_id);
    END IF;
  END LOOP;

  RETURN repaired;
END;
$$;
--> statement-breakpoint

-- Step 5. Helper: gives each remaining unknown marker a blank exactly as the quiz does when it shows
-- the question (normalizeBlankPromptMarkers): in order of appearance, the next blank not yet used.
CREATE OR REPLACE FUNCTION pg_temp.blank_marker_repair_assign_like_quiz(
  content text,
  blank_ids text[]
)
  RETURNS text
  LANGUAGE plpgsql
  IMMUTABLE
AS
$$
DECLARE
  repaired         text    := content;
  marker_id        text;
  blank_id         text;
  marker_ids       text[];
  assigned_ids     text[]  := ARRAY []::text[];
  next_blank_index integer := 1;
  blank_count      integer := coalesce(array_length(blank_ids, 1), 0);
BEGIN
  SELECT array_agg(markers.marker_id ORDER BY markers.first_position)
  INTO marker_ids
  FROM (
    SELECT found.match[1] AS marker_id, min(found.position) AS first_position
    FROM regexp_matches(content, '<blank-answer-([^>]+)>', 'g') WITH ORDINALITY AS found(match, position)
    GROUP BY found.match[1]
  ) markers;

  FOREACH marker_id IN ARRAY coalesce(marker_ids, ARRAY []::text[]) LOOP
    IF marker_id = ANY (blank_ids) THEN
      assigned_ids := assigned_ids || marker_id;
      CONTINUE;
    END IF;

    WHILE next_blank_index <= blank_count AND blank_ids[next_blank_index] = ANY (assigned_ids) LOOP
      next_blank_index := next_blank_index + 1;
    END LOOP;

    blank_id := coalesce(blank_ids[next_blank_index], marker_id);
    assigned_ids := assigned_ids || blank_id;
    next_blank_index := next_blank_index + 1;
    repaired := pg_temp.blank_marker_repair_replace_marker(repaired, marker_id, blank_id);
  END LOOP;

  RETURN repaired;
END;
$$;
--> statement-breakpoint

-- Step 6. Every fill-in-the-blanks question with its course and its own blanks, in the order the
-- quiz reads them.
CREATE TEMP TABLE blank_marker_repair_questions AS
SELECT
  questions.id AS question_id,
  chapters.course_id,
  coalesce(
    (
      SELECT array_agg(blanks.id::text ORDER BY blanks.created_at, blanks.id)
      FROM assessment_question_blanks blanks
      WHERE blanks.question_id = questions.id
    ),
    ARRAY []::text[]
  ) AS blank_ids
FROM assessment_questions questions
JOIN assessments ON assessments.id = questions.assessment_id
JOIN lessons ON lessons.id = assessments.lesson_id
JOIN chapters ON chapters.id = lessons.chapter_id
WHERE questions.question_type IN ('fill_in_the_blanks_text', 'fill_in_the_blanks_dnd');
--> statement-breakpoint

-- Step 7. Stale markers: markers in a prompt that hold a blank ID that is not the question's own.
CREATE TEMP TABLE blank_marker_repair_stale_markers AS
SELECT DISTINCT
  repair_questions.question_id,
  repair_questions.course_id,
  repair_questions.blank_ids,
  found.match[1] AS marker_id
FROM blank_marker_repair_questions repair_questions
JOIN assessment_questions questions ON questions.id = repair_questions.question_id
CROSS JOIN LATERAL jsonb_each_text(questions.prompt) AS prompt_text(language, content)
CROSS JOIN LATERAL regexp_matches(prompt_text.content, '<blank-answer-([^>]+)>', 'g') AS found(match)
WHERE found.match[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND NOT found.match[1] = ANY (repair_questions.blank_ids);
--> statement-breakpoint

-- Step 8. Exact repairs after one copy: uuidv5(marker, this course) is one of the question's blanks.
CREATE TEMP TABLE blank_marker_repair_one_copy_matches AS
SELECT stale.question_id, stale.marker_id, candidate.blank_id
FROM blank_marker_repair_stale_markers stale
CROSS JOIN LATERAL (
  SELECT pg_temp.blank_marker_repair_uuid_v5(stale.marker_id, stale.course_id)::text AS blank_id
) candidate
WHERE candidate.blank_id = ANY (stale.blank_ids);
--> statement-breakpoint

-- Step 9. Courses whose prompts contain each stale marker: a course copied from a copy was copied
-- from one of them, because that course kept the same stale marker.
CREATE TEMP TABLE blank_marker_repair_marker_courses AS
SELECT DISTINCT found.match[1] AS marker_id, chapters.course_id
FROM assessment_questions questions
JOIN assessments ON assessments.id = questions.assessment_id
JOIN lessons ON lessons.id = assessments.lesson_id
JOIN chapters ON chapters.id = lessons.chapter_id
CROSS JOIN LATERAL jsonb_each_text(questions.prompt) AS prompt_text(language, content)
CROSS JOIN LATERAL regexp_matches(prompt_text.content, '<blank-answer-([^>]+)>', 'g') AS found(match)
WHERE found.match[1] IN (SELECT marker_id FROM blank_marker_repair_stale_markers);
--> statement-breakpoint

-- Step 10. Exact repairs after two copies, for markers step 8 did not match:
-- uuidv5(uuidv5(marker, middle course), this course) is one of the question's blanks.
CREATE TEMP TABLE blank_marker_repair_two_copy_matches AS
SELECT DISTINCT stale.question_id, stale.marker_id, candidate.blank_id
FROM blank_marker_repair_stale_markers stale
JOIN blank_marker_repair_marker_courses middle ON middle.marker_id = stale.marker_id
CROSS JOIN LATERAL (
  SELECT pg_temp.blank_marker_repair_uuid_v5(
    pg_temp.blank_marker_repair_uuid_v5(stale.marker_id, middle.course_id)::text,
    stale.course_id
  )::text AS blank_id
) candidate
WHERE candidate.blank_id = ANY (stale.blank_ids)
  AND NOT EXISTS (
    SELECT 1
    FROM blank_marker_repair_one_copy_matches one_copy
    WHERE one_copy.question_id = stale.question_id AND one_copy.marker_id = stale.marker_id
  );
--> statement-breakpoint

-- Step 11. The exact repairs to apply: a marker with exactly one match, whose blank no other marker
-- of the question is matched to. Anything else is left to the quiz's rule in step 12.
CREATE TEMP TABLE blank_marker_repair_exact_matches AS
WITH matches AS (
  SELECT question_id, marker_id, blank_id FROM blank_marker_repair_one_copy_matches
  UNION
  SELECT question_id, marker_id, blank_id FROM blank_marker_repair_two_copy_matches
),
single_match_per_marker AS (
  SELECT question_id, marker_id, min(blank_id) AS blank_id
  FROM matches
  GROUP BY question_id, marker_id
  HAVING count(DISTINCT blank_id) = 1
)
SELECT single_match.*
FROM single_match_per_marker single_match
WHERE NOT EXISTS (
  SELECT 1
  FROM single_match_per_marker other_marker
  WHERE other_marker.question_id = single_match.question_id
    AND other_marker.blank_id = single_match.blank_id
    AND other_marker.marker_id <> single_match.marker_id
);
--> statement-breakpoint

-- Step 12. The repaired prompt of every question with a broken prompt or description: exact
-- repairs first, then the quiz's rule for what is left, in every language.
CREATE TEMP TABLE blank_marker_repair_repaired_prompts AS
WITH broken_questions AS (
  SELECT repair_questions.*, questions.prompt, questions.description
  FROM blank_marker_repair_questions repair_questions
  JOIN assessment_questions questions ON questions.id = repair_questions.question_id
  WHERE EXISTS (
    SELECT 1
    FROM (
      SELECT prompt_text.content
      FROM jsonb_each_text(questions.prompt) AS prompt_text(language, content)
      UNION ALL
      SELECT description_text.content
      FROM jsonb_each_text(coalesce(questions.description, '{}'::jsonb)) AS description_text(language, content)
    ) AS question_text
    CROSS JOIN LATERAL regexp_matches(question_text.content, '<blank-answer-([^>]+)>', 'g') AS found(match)
    WHERE NOT found.match[1] = ANY (repair_questions.blank_ids)
  )
),
exact_matches_per_question AS (
  SELECT question_id, jsonb_object_agg(marker_id, blank_id) AS exact_blank_ids
  FROM blank_marker_repair_exact_matches
  GROUP BY question_id
)
SELECT
  broken.question_id,
  (
    SELECT jsonb_object_agg(
      prompt_text.language,
      to_jsonb(
        pg_temp.blank_marker_repair_assign_like_quiz(
          pg_temp.blank_marker_repair_apply_exact(
            prompt_text.content,
            coalesce(exact_matches.exact_blank_ids, '{}'::jsonb)
          ),
          broken.blank_ids
        )
      )
    )
    FROM jsonb_each_text(broken.prompt) AS prompt_text(language, content)
  ) AS prompt,
  EXISTS (
    SELECT 1
    FROM jsonb_each_text(coalesce(broken.description, '{}'::jsonb)) AS description_text(language, content)
    CROSS JOIN LATERAL regexp_matches(description_text.content, '<blank-answer-([^>]+)>', 'g') AS found(match)
    WHERE NOT found.match[1] = ANY (broken.blank_ids)
  ) AS has_broken_description
FROM broken_questions broken
LEFT JOIN exact_matches_per_question exact_matches ON exact_matches.question_id = broken.question_id;
--> statement-breakpoint

-- Step 13. Saves the repaired prompts, and replaces broken descriptions with them.
UPDATE assessment_questions questions
SET
  prompt = repaired.prompt,
  description = CASE
    WHEN repaired.has_broken_description THEN repaired.prompt
    ELSE questions.description
  END
FROM blank_marker_repair_repaired_prompts repaired
WHERE questions.id = repaired.question_id
  AND repaired.prompt IS NOT NULL;
--> statement-breakpoint

-- Step 14. Cleanup.
DROP TABLE
  blank_marker_repair_repaired_prompts,
  blank_marker_repair_exact_matches,
  blank_marker_repair_two_copy_matches,
  blank_marker_repair_marker_courses,
  blank_marker_repair_one_copy_matches,
  blank_marker_repair_stale_markers,
  blank_marker_repair_questions;

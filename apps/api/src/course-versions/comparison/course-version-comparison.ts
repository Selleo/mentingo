import {
  COURSE_VERSION_CHANGE_KINDS,
  LESSON_VERSION_CHANGE_STATUSES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { isEqual, isPlainObject } from "lodash";
import { match } from "ts-pattern";

import { EMBED_RESOURCE_CONTENT_TYPE } from "src/lesson/repositories/lesson.constants";

import {
  DERIVED_MARKUP_ATTRIBUTES,
  LESSON_CONTENT_SNAPSHOT_KEYS,
  VERSION_IDENTITY_FIELDS,
  VERSION_WORDING_FIELDS,
  WORDING_UPDATE_KINDS,
  WORDING_VALUE_KINDS,
} from "./course-version-comparison.constants";

import type {
  CourseVersionComparison,
  CourseVersionWordingChange,
  LessonVersionChange,
  LessonVersionChangeStatus,
  VersionWordingSource,
  VersionWordingUpdate,
  VersionWordingValue,
} from "./course-version-comparison.types";
import type { LocalizedText, SupportedLanguages } from "@repo/shared";
import type { UUIDType } from "src/common";
import type { SourceSnapshot } from "src/course-transfer/types/course-transfer-graph.types";

type SnapshotRow = Record<string, unknown>;
type LessonResourceRow = SourceSnapshot["lessonResources"][number];
type ContentSource = (typeof LESSON_CONTENT_SNAPSHOT_KEYS)[number] | "aiMentorDocuments";

type KeyedRow = { source: ContentSource | "lessons" | "chapters"; row: SnapshotRow; key: string };
type RowReference = { field: string; id: string };
type ReferenceKeyResolver = (field: string, id: string) => string | undefined;

/** A version's content with every row keyed by what it is instead of its ID. */
type DescribedVersion = {
  chaptersByLineage: Map<string, SnapshotRow>;
  lessonsByLineage: Map<string, SnapshotRow>;
  lessonContentByLineage: Map<string, KeyedRow[]>;
  lessonMediaByLineage: Map<string, string[]>;
  textTokenById: Map<string, string>;
  idByTextToken: Map<string, string>;
  chapterLineageById: Map<string, string>;
};

const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const RESOURCE_TOKEN_PREFIX = "resource:";
const LESSON_KEY = "lesson";
/**
 * Lesson-owned rows may share their ID with the lesson (assessments backfilled from the legacy quiz
 * model do), so a reference to the lesson is told apart by its field, not by the ID alone.
 */
const LESSON_REFERENCE_FIELD = "lessonId";

const noReferenceKeys: ReferenceKeyResolver = () => undefined;

const isReferenceField = (field: string) => field.endsWith("Id") || field.endsWith("Ids");

const wordingFieldsOf = (source: string): string[] =>
  source in VERSION_WORDING_FIELDS
    ? Object.keys(VERSION_WORDING_FIELDS[source as VersionWordingSource])
    : [];

const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (isPlainObject(value)) {
    const entries = Object.entries(value as SnapshotRow).sort(([left], [right]) =>
      left.localeCompare(right),
    );
    return `{${entries.map(([field, nested]) => `${field}:${stableStringify(nested)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
};

/** Copies may write resource links with the tenant host; both forms point at the same resource. */
const TENANT_HOST_BEFORE_RESOURCE_PATH =
  /https?:\/\/[^/"'\s<>]+(?=\/api\/(?:lesson|articles|news)\/)/g;

const MARKUP_TAG = /<[a-z][^<>]*>/gi;
const DERIVED_MARKUP_ATTRIBUTE = new RegExp(
  `\\s+(?:${DERIVED_MARKUP_ATTRIBUTES.join("|")})(?=[\\s/>=])(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>\`]+))?`,
  "gi",
);

const withoutDerivedMarkup = (text: string) =>
  text.replace(MARKUP_TAG, (tag) => tag.replace(DERIVED_MARKUP_ATTRIBUTE, ""));

const tokenizeTextIds = (text: string, tokenById: Map<string, string>) =>
  text.replace(UUID_PATTERN, (id) => tokenById.get(id.toLowerCase()) ?? id);

/** Changes every text of a value, recursively for localized values. */
const mapTexts = (value: unknown, mapText: (text: string) => string): unknown => {
  if (typeof value === "string") return mapText(value);
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value as SnapshotRow).map(([field, nested]) => [
        field,
        mapTexts(nested, mapText),
      ]),
    );
  }
  return value;
};

/**
 * Text as compared: IDs inside it (resources, blanks) become tokens, resource links lose the
 * tenant host and markup loses the attributes that are not content. Only for comparing; stored
 * text keeps its links and markup as written.
 */
const normalizeText = (value: unknown, tokenById: Map<string, string>): unknown =>
  mapTexts(value, (text) =>
    tokenizeTextIds(
      withoutDerivedMarkup(text).replace(TENANT_HOST_BEFORE_RESOURCE_PATH, ""),
      tokenById,
    ),
  );

const collectTextTokens = (value: unknown, prefix: string): string[] => {
  const normalized = stableStringify(value);
  return [...normalized.matchAll(new RegExp(`${prefix}[^"\\\\)\\s]*`, "g"))].map(
    ([token]) => token,
  );
};

const singleLanguageTextFieldsOf = (source: string): string[] =>
  source in VERSION_WORDING_FIELDS
    ? Object.entries(
        VERSION_WORDING_FIELDS[source as VersionWordingSource] as Record<string, { kind: string }>,
      )
        .filter(([, { kind }]) => kind === WORDING_VALUE_KINDS.SINGLE_LANGUAGE_TEXT)
        .map(([field]) => field)
    : [];

/**
 * Rows stored once per language carry their language only inside the wording value; the language
 * is structure, so each language's row pairs only with the same language's row.
 */
const wordingLanguagesOf = (source: string, row: SnapshotRow): [string, unknown][] =>
  singleLanguageTextFieldsOf(source).map((field) => {
    const value = row[field];
    const languages = isPlainObject(value) ? Object.keys(value as SnapshotRow).sort() : [];
    return [`${field}:languages`, languages];
  });

/** The fields that make up a row's structure, with references to sibling rows replaced by keys. */
const structuralFields = (
  source: string,
  row: SnapshotRow,
  keyOfReference: ReferenceKeyResolver,
  tokenById: Map<string, string>,
) => {
  const wordingFields = new Set(wordingFieldsOf(source));

  return Object.fromEntries([
    ...Object.entries(row)
      .filter(([field]) => !VERSION_IDENTITY_FIELDS.has(field) && !wordingFields.has(field))
      .flatMap(([field, value]): [string, unknown][] => {
        if (!isReferenceField(field)) return [[field, normalizeText(value, tokenById)]];
        const referencedKey = typeof value === "string" ? keyOfReference(field, value) : undefined;
        return referencedKey ? [[field, referencedKey]] : [];
      }),
    ...wordingLanguagesOf(source, row),
  ]);
};

const blankIdsInPromptOrder = (question: SnapshotRow, blankIds: Set<string>) => {
  const prompt = question.prompt;
  const texts = isPlainObject(prompt)
    ? Object.entries(prompt as SnapshotRow)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([, text]) => String(text ?? ""))
    : [];
  const ordered: string[] = [];

  for (const text of texts) {
    for (const [match] of text.matchAll(UUID_PATTERN)) {
      const id = match.toLowerCase();
      if (blankIds.has(id) && !ordered.includes(id)) ordered.push(id);
    }
  }

  return ordered;
};

const buildResourceTokens = (snapshot: SourceSnapshot) => {
  const tokenById = new Map<string, string>();
  const register = (id: string, reference: string | null) => {
    if (reference) tokenById.set(id.toLowerCase(), `${RESOURCE_TOKEN_PREFIX}${reference}`);
  };

  snapshot.lessonContentResources.forEach(({ id, reference }) => register(id, reference));
  snapshot.lessonResources.forEach(({ resource }) => register(resource.id, resource.reference));
  snapshot.questionResources.forEach(({ resource }) => register(resource.id, resource.reference));

  return tokenById;
};

/** Finds the lesson-owned rows of one lesson by following references outward from the lesson. */
const collectLessonRows = (snapshot: SourceSnapshot, lessonId: string) => {
  const ownedIds = new Set<string>([lessonId]);
  const parentByRow = new Map<SnapshotRow, RowReference>();
  const sourceByRow = new Map<SnapshotRow, ContentSource>();
  const candidates = LESSON_CONTENT_SNAPSHOT_KEYS.flatMap((source) =>
    (snapshot[source] as unknown as SnapshotRow[]).map((row) => ({ source, row })),
  );
  let foundRow = true;

  while (foundRow) {
    foundRow = false;
    for (const { source, row } of candidates) {
      if (sourceByRow.has(row)) continue;
      const parentField = Object.entries(row).find(
        ([field, value]) =>
          field !== "id" &&
          isReferenceField(field) &&
          typeof value === "string" &&
          ownedIds.has(value),
      );
      if (!parentField) continue;

      sourceByRow.set(row, source);
      parentByRow.set(row, { field: parentField[0], id: String(parentField[1]) });
      if (typeof row.id === "string") ownedIds.add(row.id);
      foundRow = true;
    }
  }

  const documentLinks = [...sourceByRow.entries()].filter(
    ([, source]) => source === "aiMentorDocumentLinks",
  );
  for (const [link] of documentLinks) {
    const document = (snapshot.aiMentorDocuments as unknown as SnapshotRow[]).find(
      ({ id }) => id === link.documentId,
    );
    const linkParent = parentByRow.get(link);
    if (!document || !linkParent || sourceByRow.has(document)) continue;
    sourceByRow.set(document, "aiMentorDocuments");
    parentByRow.set(document, linkParent);
  }

  return { sourceByRow, parentByRow };
};

const describeLessonContent = (
  snapshot: SourceSnapshot,
  lesson: SnapshotRow,
  tokenById: Map<string, string>,
) => {
  const lessonId = String(lesson.id);
  const { sourceByRow, parentByRow } = collectLessonRows(snapshot, lessonId);
  const rowById = new Map(
    [...sourceByRow.keys()].flatMap((row) => (typeof row.id === "string" ? [[row.id, row]] : [])),
  );
  const keyById = new Map<string, string>();
  const rowOfReference = (field: string, id: string) =>
    field === LESSON_REFERENCE_FIELD ? undefined : rowById.get(id);
  const keyOfReference: ReferenceKeyResolver = (field, id) => {
    if (field === LESSON_REFERENCE_FIELD) return LESSON_KEY;
    return keyById.get(id) ?? (id === lessonId ? LESSON_KEY : undefined);
  };
  const keyByRow = new Map<SnapshotRow, string>();
  const usedKeys = new Map<string, number>();
  const blankIds = new Set(
    [...sourceByRow.entries()]
      .filter(([, source]) => source === "assessmentQuestionBlanks")
      .flatMap(([row]) => (typeof row.id === "string" ? [row.id] : [])),
  );

  const keyOf = (row: SnapshotRow): string => {
    const knownKey = keyByRow.get(row);
    if (knownKey) return knownKey;

    const source = sourceByRow.get(row) as ContentSource;
    const parentReference = parentByRow.get(row);
    const parent = parentReference && rowOfReference(parentReference.field, parentReference.id);
    const parentKey = parent ? keyOf(parent) : LESSON_KEY;

    if (source === "assessmentQuestionBlanks" && parent) {
      const ordinal = blankIdsInPromptOrder(parent, blankIds).indexOf(String(row.id));
      if (ordinal >= 0) {
        const blankKey = `${parentKey}/blank#${ordinal}`;
        keyByRow.set(row, blankKey);
        keyById.set(String(row.id), blankKey);
        tokenById.set(String(row.id).toLowerCase(), blankKey);
        return blankKey;
      }
    }

    for (const [field, value] of Object.entries(row)) {
      const referenced =
        isReferenceField(field) && typeof value === "string" && rowOfReference(field, value);
      if (referenced && referenced !== row && field !== "id") keyOf(referenced);
    }

    const baseKey = `${parentKey}/${source}:${stableStringify(
      structuralFields(source, row, keyOfReference, tokenById),
    )}`;
    const occurrence = usedKeys.get(baseKey) ?? 0;
    usedKeys.set(baseKey, occurrence + 1);
    const rowKey = occurrence ? `${baseKey}#${occurrence}` : baseKey;

    keyByRow.set(row, rowKey);
    if (typeof row.id === "string") keyById.set(row.id, rowKey);
    return rowKey;
  };

  const blankRows = [...sourceByRow.keys()].filter(
    (row) => sourceByRow.get(row) === "assessmentQuestionBlanks",
  );
  [...blankRows, ...sourceByRow.keys()].forEach(keyOf);

  return [...sourceByRow.keys()].map((row) => ({
    source: sourceByRow.get(row) as ContentSource,
    row,
    key: keyOf(row),
  }));
};

/** Embedded pages are the same only when they also open in fullscreen the same way. */
const describeAttachedResource = (
  resource: LessonResourceRow["resource"],
  relation: LessonResourceRow["relation"],
) => {
  const attachment = `${relation.relationshipType}:${resource.reference}`;
  if (resource.contentType !== EMBED_RESOURCE_CONTENT_TYPE) return attachment;

  return `${attachment}:fullscreen=${Boolean(resource.metadata?.allowFullscreen)}`;
};

const describeVersion = (snapshot: SourceSnapshot): DescribedVersion => {
  const textTokenById = buildResourceTokens(snapshot);
  const chaptersByLineage = new Map<string, SnapshotRow>();
  const chapterLineageById = new Map<string, string>();
  const lessonsByLineage = new Map<string, SnapshotRow>();
  const lessonContentByLineage = new Map<string, KeyedRow[]>();
  const lessonMediaByLineage = new Map<string, string[]>();

  for (const chapter of snapshot.chapters) {
    chaptersByLineage.set(chapter.lineageId, chapter);
    chapterLineageById.set(chapter.id, chapter.lineageId);
  }

  for (const lesson of snapshot.lessons) {
    lessonsByLineage.set(lesson.lineageId, lesson);
    lessonContentByLineage.set(
      lesson.lineageId,
      describeLessonContent(snapshot, lesson as unknown as SnapshotRow, textTokenById),
    );
  }

  for (const lesson of snapshot.lessons) {
    const contentRows = lessonContentByLineage.get(lesson.lineageId) ?? [];
    const questionIds = new Set(
      contentRows.filter(({ source }) => source === "questions").map(({ row }) => row.id),
    );
    const attachedMedia = [
      ...snapshot.lessonResources
        .filter(({ relation }) => relation.entityId === lesson.id)
        .map(({ resource, relation }) => describeAttachedResource(resource, relation)),
      ...snapshot.questionResources
        .filter(({ relation }) => questionIds.has(relation.entityId))
        .map(
          ({ resource, relation }) => `question-${relation.relationshipType}:${resource.reference}`,
        ),
    ];
    const embeddedMedia = [lesson.description, ...contentRows.map(({ row }) => row)].flatMap(
      (value) => collectTextTokens(normalizeText(value, textTokenById), RESOURCE_TOKEN_PREFIX),
    );

    lessonMediaByLineage.set(lesson.lineageId, [...attachedMedia, ...embeddedMedia].sort());
  }

  const idByTextToken = new Map<string, string>();
  for (const [id, token] of textTokenById) {
    if (!idByTextToken.has(token)) idByTextToken.set(token, id);
  }

  return {
    chaptersByLineage,
    lessonsByLineage,
    lessonContentByLineage,
    lessonMediaByLineage,
    textTokenById,
    idByTextToken,
    chapterLineageById,
  };
};

/** Where a lesson sits is compared separately, so a moved lesson can still be the same lesson. */
const LESSON_PLACEMENT_FIELDS = new Set(["displayOrder", "chapterId"]);

const lessonStructure = (version: DescribedVersion, lineageId: string) => {
  const lesson = version.lessonsByLineage.get(lineageId) as SnapshotRow;
  const lessonWithoutPlacement = Object.fromEntries(
    Object.entries(lesson).filter(([field]) => !LESSON_PLACEMENT_FIELDS.has(field)),
  );

  return stableStringify({
    lesson: structuralFields(
      "lessons",
      lessonWithoutPlacement,
      noReferenceKeys,
      version.textTokenById,
    ),
    content: (version.lessonContentByLineage.get(lineageId) ?? []).map(({ key }) => key).sort(),
    media: version.lessonMediaByLineage.get(lineageId),
  });
};

/**
 * Converts draft text into the current version's text: draft resource and blank IDs become its
 * own. Links keep the form the editor wrote them in.
 */
const toPublishedText = (
  draftValue: unknown,
  draft: DescribedVersion,
  published: DescribedVersion,
): VersionWordingValue => {
  const tokenized = mapTexts(draftValue, (text) => tokenizeTextIds(text, draft.textTokenById));
  const tokenPattern = new RegExp(
    [...published.idByTextToken.keys()]
      .sort((left, right) => right.length - left.length)
      .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|") || "$^",
    "g",
  );
  return mapTexts(tokenized, (text) =>
    text.replace(tokenPattern, (token) => published.idByTextToken.get(token) ?? token),
  ) as VersionWordingValue;
};

const compareRowWording = (
  source: VersionWordingSource,
  publishedRow: SnapshotRow,
  draftRow: SnapshotRow,
  context: {
    lessonLineageId: UUIDType | null;
    draft: DescribedVersion;
    published: DescribedVersion;
  },
): CourseVersionWordingChange[] =>
  wordingFieldsOf(source).flatMap((field) => {
    const before = publishedRow[field] ?? null;
    const draftValue = draftRow[field] ?? null;
    const unchanged = isEqual(
      normalizeText(before, context.published.textTokenById),
      normalizeText(draftValue, context.draft.textTokenById),
    );
    if (unchanged) return [];

    return [
      {
        source,
        field,
        lessonLineageId: context.lessonLineageId,
        publishedRowId: publishedRow.id as UUIDType,
        before: before as VersionWordingValue,
        after: toPublishedText(draftValue, context.draft, context.published),
      } as CourseVersionWordingChange,
    ];
  });

/** Lineages of lessons in course order: chapter by chapter, each chapter's lessons in order. */
const lessonLineagesInCourseOrder = (version: DescribedVersion) => {
  const chapterOrder = (lesson: SnapshotRow) => {
    const chapterLineageId = version.chapterLineageById.get(String(lesson.chapterId));
    const chapter = chapterLineageId ? version.chaptersByLineage.get(chapterLineageId) : undefined;
    return Number(chapter?.displayOrder ?? 0);
  };

  return [...version.lessonsByLineage.entries()]
    .sort(
      ([, left], [, right]) =>
        chapterOrder(left) - chapterOrder(right) ||
        Number(left.displayOrder) - Number(right.displayOrder),
    )
    .map(([lineageId]) => lineageId);
};

/** The longest run of positions that is already in order; everything outside it has moved. */
const longestIncreasingRun = (positions: number[]) => {
  const runEndIndexByLength: number[] = [];
  const previousIndexByIndex = new Array<number>(positions.length).fill(-1);

  positions.forEach((position, index) => {
    let low = 0;
    let high = runEndIndexByLength.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (positions[runEndIndexByLength[middle]] < position) low = middle + 1;
      else high = middle;
    }
    if (low > 0) previousIndexByIndex[index] = runEndIndexByLength[low - 1];
    runEndIndexByLength[low] = index;
  });

  const inOrder = new Set<number>();
  let index = runEndIndexByLength.at(-1) ?? -1;
  while (index !== -1) {
    inOrder.add(index);
    index = previousIndexByIndex[index];
  }

  return inOrder;
};

/**
 * Lessons in both versions that changed chapter or changed order relative to the other lessons.
 * Moving one lesson marks only that lesson; lessons that shift because others were added or
 * removed around them are not moved.
 */
const findMovedLessonLineages = (published: DescribedVersion, draft: DescribedVersion) => {
  const publishedOrder = lessonLineagesInCourseOrder(published);
  const publishedPositionByLineage = new Map(
    publishedOrder.map((lineageId, position) => [lineageId, position]),
  );
  const sharedDraftOrder = lessonLineagesInCourseOrder(draft).filter((lineageId) =>
    publishedPositionByLineage.has(lineageId),
  );
  const inOrder = longestIncreasingRun(
    sharedDraftOrder.map((lineageId) => publishedPositionByLineage.get(lineageId) ?? 0),
  );
  const chapterLineageOf = (version: DescribedVersion, lineageId: string) =>
    version.chapterLineageById.get(String(version.lessonsByLineage.get(lineageId)?.chapterId));

  return new Set(
    sharedDraftOrder.filter(
      (lineageId, index) =>
        !inOrder.has(index) ||
        chapterLineageOf(published, lineageId) !== chapterLineageOf(draft, lineageId),
    ),
  );
};

const compareLesson = (
  lineageId: string,
  published: DescribedVersion,
  draft: DescribedVersion,
  movedLessonLineageIds: Set<string>,
): { change: LessonVersionChange; wordingChanges: CourseVersionWordingChange[] } => {
  const publishedLesson = published.lessonsByLineage.get(lineageId);
  const draftLesson = draft.lessonsByLineage.get(lineageId);
  const describe = (status: LessonVersionChangeStatus): LessonVersionChange => ({
    lineageId: lineageId as UUIDType,
    publishedLessonId: (publishedLesson?.id as UUIDType | undefined) ?? null,
    draftLessonId: (draftLesson?.id as UUIDType | undefined) ?? null,
    title: ((draftLesson ?? publishedLesson)?.title as LocalizedText | undefined) ?? null,
    status,
  });

  if (!publishedLesson) {
    return { change: describe(LESSON_VERSION_CHANGE_STATUSES.ADDED), wordingChanges: [] };
  }
  if (!draftLesson) {
    return { change: describe(LESSON_VERSION_CHANGE_STATUSES.REMOVED), wordingChanges: [] };
  }
  if (lessonStructure(published, lineageId) !== lessonStructure(draft, lineageId)) {
    return { change: describe(LESSON_VERSION_CHANGE_STATUSES.STRUCTURAL), wordingChanges: [] };
  }

  const context = { lessonLineageId: lineageId as UUIDType, draft, published };
  const draftRowsByKey = new Map(
    (draft.lessonContentByLineage.get(lineageId) ?? []).map((keyed) => [keyed.key, keyed]),
  );
  const wordingChanges = [
    ...compareRowWording("lessons", publishedLesson, draftLesson, context),
    ...(published.lessonContentByLineage.get(lineageId) ?? []).flatMap(({ source, row, key }) => {
      const draftRow = draftRowsByKey.get(key)?.row;
      if (!draftRow || !(source in VERSION_WORDING_FIELDS)) return [];
      return compareRowWording(source as VersionWordingSource, row, draftRow, context);
    }),
  ];

  const status = match({
    hasWordingChanges: wordingChanges.length > 0,
    isMoved: movedLessonLineageIds.has(lineageId),
  })
    .with({ hasWordingChanges: true }, () => LESSON_VERSION_CHANGE_STATUSES.WORDING)
    .with({ isMoved: true }, () => LESSON_VERSION_CHANGE_STATUSES.MOVED)
    .otherwise(() => LESSON_VERSION_CHANGE_STATUSES.IDENTICAL);

  return { change: describe(status), wordingChanges };
};

const compareChapters = (published: DescribedVersion, draft: DescribedVersion) => {
  const lineageIds = new Set([
    ...published.chaptersByLineage.keys(),
    ...draft.chaptersByLineage.keys(),
  ]);
  let chaptersChanged = false;
  const wordingChanges: CourseVersionWordingChange[] = [];

  for (const lineageId of lineageIds) {
    const publishedChapter = published.chaptersByLineage.get(lineageId);
    const draftChapter = draft.chaptersByLineage.get(lineageId);
    const sameStructure =
      publishedChapter &&
      draftChapter &&
      isEqual(
        structuralFields("chapters", publishedChapter, noReferenceKeys, published.textTokenById),
        structuralFields("chapters", draftChapter, noReferenceKeys, draft.textTokenById),
      );

    if (!sameStructure) {
      chaptersChanged = true;
      continue;
    }

    wordingChanges.push(
      ...compareRowWording("chapters", publishedChapter, draftChapter, {
        lessonLineageId: null,
        draft,
        published,
      }),
    );
  }

  return { chaptersChanged, wordingChanges };
};

const SUPPORTED_LANGUAGE_CODES = new Set<string>(Object.values(SUPPORTED_LANGUAGES));

const isLanguageKeyed = (value: unknown): value is Record<string, unknown> =>
  isPlainObject(value) &&
  Object.keys(value as object).length > 0 &&
  Object.keys(value as object).every((key) => SUPPORTED_LANGUAGE_CODES.has(key));

const isLanguageList = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((item) => typeof item === "string" && SUPPORTED_LANGUAGE_CODES.has(item));

/** The languages a row is stored for, when it is stored once per language. */
const rowLanguagesOf = (source: string, row: SnapshotRow): string[] => {
  if (typeof row.language === "string") return [row.language];

  return singleLanguageTextFieldsOf(source).flatMap((field) =>
    isLanguageKeyed(row[field]) ? Object.keys(row[field] as object) : [],
  );
};

const valueInLanguages = (value: unknown, languages: Set<string>): unknown => {
  if (isLanguageKeyed(value)) {
    return Object.fromEntries(
      Object.entries(value).filter(([language]) => languages.has(language)),
    );
  }
  if (isLanguageList(value)) return value.filter((language) => languages.has(language));
  return value;
};

/**
 * The snapshot as learners of the given languages see it: translations into other languages, rows
 * stored only for other languages and other languages in language lists are left out.
 */
const snapshotInLanguages = (
  snapshot: SourceSnapshot,
  comparedLanguages: SupportedLanguages[],
): SourceSnapshot => {
  const languages = new Set<string>(comparedLanguages);
  const rowInLanguages = (source: string, row: SnapshotRow): SnapshotRow[] => {
    const rowLanguages = rowLanguagesOf(source, row);
    if (rowLanguages.length && !rowLanguages.some((language) => languages.has(language))) return [];

    return [
      Object.fromEntries(
        Object.entries(row).map(([field, value]) => [field, valueInLanguages(value, languages)]),
      ),
    ];
  };

  return Object.fromEntries(
    Object.entries(snapshot).map(([source, rows]) => [
      source,
      Array.isArray(rows)
        ? rows.flatMap((row) =>
            isPlainObject(row) ? rowInLanguages(source, row as SnapshotRow) : [row],
          )
        : rows,
    ]),
  ) as unknown as SourceSnapshot;
};

/**
 * Compares a draft with the current version. Lessons and chapters are matched by lineage; their
 * content by what it is. A change outside the wording fields makes the draft structural. Only the
 * current version's languages are compared: content added in a new language changes nothing for
 * its learners.
 */
export const compareCourseVersions = (
  publishedSnapshot: SourceSnapshot,
  draftSnapshot: SourceSnapshot,
): CourseVersionComparison => {
  const comparedLanguages = publishedSnapshot.course.availableLocales;
  const published = describeVersion(snapshotInLanguages(publishedSnapshot, comparedLanguages));
  const draft = describeVersion(snapshotInLanguages(draftSnapshot, comparedLanguages));
  const chapterComparison = compareChapters(published, draft);
  const lessonLineageIds = [
    ...new Set([...published.lessonsByLineage.keys(), ...draft.lessonsByLineage.keys()]),
  ];
  const movedLessonLineageIds = findMovedLessonLineages(published, draft);
  const lessonComparisons = lessonLineageIds.map((lineageId) =>
    compareLesson(lineageId, published, draft, movedLessonLineageIds),
  );
  const wordingChanges = [
    ...chapterComparison.wordingChanges,
    ...lessonComparisons.flatMap(({ wordingChanges: lessonWording }) => lessonWording),
  ];
  const structural =
    chapterComparison.chaptersChanged ||
    movedLessonLineageIds.size > 0 ||
    lessonComparisons.some(({ change }) =>
      [
        LESSON_VERSION_CHANGE_STATUSES.ADDED,
        LESSON_VERSION_CHANGE_STATUSES.REMOVED,
        LESSON_VERSION_CHANGE_STATUSES.STRUCTURAL,
      ].some((status) => status === change.status),
    );

  const kind = match({ structural, hasWordingChanges: wordingChanges.length > 0 })
    .with({ structural: true }, () => COURSE_VERSION_CHANGE_KINDS.STRUCTURAL)
    .with({ hasWordingChanges: true }, () => COURSE_VERSION_CHANGE_KINDS.WORDING)
    .otherwise(() => COURSE_VERSION_CHANGE_KINDS.NONE);

  return {
    kind,
    chaptersChanged: chapterComparison.chaptersChanged,
    lessons: lessonComparisons.map(({ change }) => change),
    wordingChanges,
  };
};

/**
 * Pairs each current-version row with the draft row it was copied into, for a draft whose copy
 * IDs are no longer known: chapters and lessons by lineage, their content by what it is, files by
 * what they point at. Rows the draft has since changed beyond their wording have no pair.
 */
export const matchDraftRowIds = (
  publishedSnapshot: SourceSnapshot,
  draftSnapshot: SourceSnapshot,
): Map<UUIDType, UUIDType> => {
  const published = describeVersion(publishedSnapshot);
  const draft = describeVersion(draftSnapshot);
  const draftIdByPublishedId = new Map<UUIDType, UUIDType>();
  const pairRows = (publishedRow: SnapshotRow | undefined, draftRow: SnapshotRow | undefined) => {
    if (typeof publishedRow?.id === "string" && typeof draftRow?.id === "string") {
      draftIdByPublishedId.set(publishedRow.id as UUIDType, draftRow.id as UUIDType);
    }
  };

  for (const [lineageId, chapter] of published.chaptersByLineage) {
    pairRows(chapter, draft.chaptersByLineage.get(lineageId));
  }

  for (const [lineageId, lesson] of published.lessonsByLineage) {
    pairRows(lesson, draft.lessonsByLineage.get(lineageId));

    const draftRowsByKey = new Map(
      (draft.lessonContentByLineage.get(lineageId) ?? []).map(({ key, row }) => [key, row]),
    );
    for (const { key, row } of published.lessonContentByLineage.get(lineageId) ?? []) {
      pairRows(row, draftRowsByKey.get(key));
    }
  }

  const resourceTokens = [...published.textTokenById].filter(([, token]) =>
    token.startsWith(RESOURCE_TOKEN_PREFIX),
  );
  for (const [publishedResourceId, token] of resourceTokens) {
    const draftResourceId = draft.idByTextToken.get(token);
    if (draftResourceId) {
      draftIdByPublishedId.set(publishedResourceId as UUIDType, draftResourceId as UUIDType);
    }
  }

  return draftIdByPublishedId;
};

/** The translations of a localized value that differ from before; null removes one. */
const changedTranslationsOf = (before: VersionWordingValue, after: LocalizedText) => {
  const beforeTranslations: Record<string, unknown> = isPlainObject(before)
    ? (before as Record<string, unknown>)
    : {};
  const languages = new Set([...Object.keys(beforeTranslations), ...Object.keys(after)]);

  return Object.fromEntries(
    [...languages].flatMap((language): [string, string | null][] => {
      const afterText = (after as Record<string, string | undefined>)[language] ?? null;
      return isEqual(beforeTranslations[language] ?? null, afterText)
        ? []
        : [[language, afterText]];
    }),
  );
};

/** The column write that applies a wording change to the current version's row. */
export const toWordingUpdate = (change: CourseVersionWordingChange): VersionWordingUpdate => {
  const fieldConfig = (
    VERSION_WORDING_FIELDS[change.source] as Record<
      string,
      { column: string; kind: (typeof WORDING_VALUE_KINDS)[keyof typeof WORDING_VALUE_KINDS] }
    >
  )[change.field];
  const target = {
    source: change.source,
    rowId: change.publishedRowId,
    column: fieldConfig.column,
  };
  const plainTextUpdate = (text: string | null): VersionWordingUpdate => ({
    ...target,
    kind: WORDING_UPDATE_KINDS.TEXT,
    text,
  });

  return match(fieldConfig.kind)
    .with(WORDING_VALUE_KINDS.LOCALIZED, (): VersionWordingUpdate => {
      if (!isPlainObject(change.after)) return plainTextUpdate(change.after as string | null);

      return {
        ...target,
        kind: WORDING_UPDATE_KINDS.TRANSLATIONS,
        changedTranslations: changedTranslationsOf(change.before, change.after as LocalizedText),
      };
    })
    .with(WORDING_VALUE_KINDS.SINGLE_LANGUAGE_TEXT, () =>
      plainTextUpdate(
        isPlainObject(change.after)
          ? (Object.values(change.after as Record<string, string>)[0] ?? "")
          : (change.after as string | null),
      ),
    )
    .with(WORDING_VALUE_KINDS.TEXT, () => plainTextUpdate(change.after as string | null))
    .exhaustive();
};

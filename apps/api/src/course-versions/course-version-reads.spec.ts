import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";

import * as schema from "src/storage/schema";

const SOURCE_ROOT = join(__dirname, "..");
const RESOLVER_FILE = "course-versions/course-version.sql.ts";
const EXCLUDED_PATH = /(\.spec\.ts$|__tests__\/|^seed\/|^storage\/migrations\/)/;

const COURSE_FILTERS_ON_CHAPTERS = [
  /eq\(\s*chapters\.courseId,\s*([\w.]+)/g,
  /inArray\(\s*chapters\.courseId,\s*([\w.]+)/g,
  /\$\{chapters\.courseId\}\s*=\s*\$\{([\w.]+)\}/g,
];

const tableNames = new Set(
  Object.entries(schema)
    .filter(([, value]) => is(value, PgTable))
    .map(([name]) => name),
);

const isJoinToAnotherTable = (comparedTo: string) => {
  const [tableName, columnName] = comparedTo.split(".");
  return Boolean(columnName) && tableNames.has(tableName);
};

const listSourceFiles = () =>
  readdirSync(SOURCE_ROOT, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".ts"))
    .map((path) => relative(SOURCE_ROOT, join(SOURCE_ROOT, path)))
    .filter((path) => path !== RESOLVER_FILE && !EXCLUDED_PATH.test(path));

const findUnresolvedCourseFilters = (path: string) => {
  const source = readFileSync(join(SOURCE_ROOT, path), "utf8");

  return COURSE_FILTERS_ON_CHAPTERS.flatMap((pattern) =>
    [...source.matchAll(pattern)]
      .filter(([, comparedTo]) => !isJoinToAnotherTable(comparedTo))
      .map((match) => `${path}:${source.slice(0, match.index).split("\n").length}: ${match[0]}`),
  );
};

describe("course version reads", () => {
  it("filters chapters by course only through the course version resolver", () => {
    const unresolvedCourseFilters = listSourceFiles().flatMap(findUnresolvedCourseFilters);

    expect(unresolvedCourseFilters).toEqual([]);
  });
});

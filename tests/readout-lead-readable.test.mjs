import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import ts from "typescript";

// Top-five rule, John 2026-12-22: a top-five Readout spot requires text Mornings can read.
// A paper without it stays in the Readout, below the top five, and the next paper moves up.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const loaded = new Map();
function load(relative) {
  const filename = path.resolve(root, relative);
  if (loaded.has(filename)) return loaded.get(filename).exports;
  const module = { exports: {} };
  loaded.set(filename, module);
  const source = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  new Function("require", "module", "exports", source)((name) => {
    if (name === "server-only") return {};
    if (name === "next/cache") return { unstable_cache: (fn) => fn };
    if (name.startsWith("@/") || name.startsWith(".")) {
      const base = name.startsWith("@/") ? path.resolve(root, name.slice(2)) : path.resolve(path.dirname(filename), name);
      const resolved = [base, `${base}.ts`, `${base}.tsx`].find(existsSync);
      assert.ok(resolved, `Missing local dependency ${name} from ${filename}`);
      return load(resolved);
    }
    return require(name);
  }, module, module.exports);
  return module.exports;
}

const { buildReadoutEditionSnapshot, preparedMorningReadoutPayload, canLeadEditorialArticle } = load("app/briefing-preview/editionSnapshot.ts");

const date = "2026-12-22";
const now = new Date("2026-12-22T10:00:00Z");
const payload = (overrides = {}) => ({ generatedAt: "2026-12-22T10:00:00Z", windowDays: 1, area: "All", cards: [], moreCards: [],
  episodes: [], regulatoryCards: [], breakingCards: [], designationCards: [], overlays: [], candidateGeneratedAt: null, ...overrides });
const card = (id, rankTotal, leadReadable, publicationClass = "research") => ({
  area: "GU", firstSeen: "2026-12-21T09:00:00Z", lastSeen: "2026-12-21T09:00:00Z",
  card: { id, kind: "paper", publicationClass, headline: `Oncology paper ${id}`, sourceLabel: "Journal", url: `https://example.org/${id}`,
    excerpt: null, rankTotal, rankTrace: [{ input: "clinicianSharers", value: rankTotal / 10 }], conversation: { authoredClinicians: 0 },
    support: { links: [] }, subAreas: [], ...(leadReadable === undefined ? {} : { leadReadable }) },
});
const publish = (input) => buildReadoutEditionSnapshot("All", preparedMorningReadoutPayload(input, []), now, [], date);
const leads = (edition) => edition.developments.map(({ development }) => development.id);
const remainder = (edition) => edition.relevant.map(({ article }) => article.id);

test("an editorial with no readable text ranked #1 drops below the top five and #6 moves up", () => {
  const pool = [
    card("editorial-no-abstract", 100, false, "commentary"),
    card("p2", 90, true), card("p3", 80, true), card("p4", 70, true), card("p5", 60, true),
    card("p6", 50, true), card("p7", 40, true),
  ];
  const edition = publish(payload({ moreCards: pool }));
  assert.deepEqual(leads(edition), ["archive-p2", "archive-p3", "archive-p4", "archive-p5", "archive-p6"]);
  assert.deepEqual(remainder(edition), ["archive-editorial-no-abstract", "archive-p7"],
    "the editorial stays in the edition, first in the remainder by its attention");
  assert.equal(edition.relevant[0].article.leadReadable, false, "the verdict is kept on the saved article as a receipt");
});

test("a paper with readable text keeps its seat, commentary included", () => {
  const pool = [card("editorial-with-text", 100, true, "commentary"), ...[90, 80, 70, 60, 50].map((rank, i) => card(`p${i + 2}`, rank, true))];
  const edition = publish(payload({ moreCards: pool }));
  assert.deepEqual(leads(edition), ["archive-editorial-with-text", "archive-p2", "archive-p3", "archive-p4", "archive-p5"]);
  assert.deepEqual(remainder(edition), ["archive-p6"]);
});

test("an unreadable paper in the middle keeps its attention position in the remainder", () => {
  const pool = [100, 90, 80, 70, 60, 50, 40, 30].map((rank, i) => card(`p${i + 1}`, rank, i !== 2 && i !== 6));
  const edition = publish(payload({ moreCards: pool }));
  assert.deepEqual(leads(edition), ["archive-p1", "archive-p2", "archive-p4", "archive-p5", "archive-p6"]);
  assert.deepEqual(remainder(edition), ["archive-p3", "archive-p7", "archive-p8"]);
});

test("fewer than five readable papers leaves fewer leads; nothing is hidden", () => {
  const pool = [card("a", 100, false), card("b", 90, true), card("c", 80, false)];
  const edition = publish(payload({ moreCards: pool }));
  assert.deepEqual(leads(edition), ["archive-b"]);
  assert.deepEqual(remainder(edition), ["archive-a", "archive-c"]);
});

test("cards without the field (before the rule, or not papers) keep the old seating", () => {
  const pool = [card("legacy", 100, undefined), ...[90, 80, 70, 60, 50].map((rank, i) => card(`p${i + 2}`, rank, true))];
  assert.deepEqual(leads(publish(payload({ moreCards: pool }))), ["archive-legacy", "archive-p2", "archive-p3", "archive-p4", "archive-p5"]);
});

test("preprints still cannot lead, whatever their text", () => {
  assert.equal(canLeadEditorialArticle({ publicationClass: "preprint", journal: "", url: "https://example.org", leadReadable: true }), false);
  assert.equal(canLeadEditorialArticle({ publicationClass: "research", journal: "", url: "https://example.org", leadReadable: false }), false);
  assert.equal(canLeadEditorialArticle({ publicationClass: "research", journal: "", url: "https://example.org", leadReadable: true }), true);
  assert.equal(canLeadEditorialArticle({ publicationClass: "research", journal: "", url: "https://example.org" }), true);
});

test("a breaking paper without readable text does not take a seat; regulatory cards keep theirs", () => {
  const breaking = (id, leadReadable) => ({ id: `breaking:${id}`, kind: "paper", publicationClass: "research", headline: `Breaking ${id}`,
    sourceLabel: "Journal", url: `https://example.org/b/${id}`, doi: null, pmid: null, pubDate: null, areas: ["GU"], articleIds: [id],
    excerpt: null, excerptSourceLabel: "Journal", leadReadable,
    metrics: { totalSharers: 6, clinicians: 6, cliniciansFeedEligible: 6, reposters: 0, recentClinicians: 6, previousClinicians: 0 } });
  const regulatory = { id: "regulatory:fda-approval", kind: "event", regulatoryKind: "approval", eligibleLabel: "FDA approval",
    headline: "FDA approves drug for prostate cancer", sourceLabel: "FDA", url: "https://www.fda.gov/drugs/approval", occurredOn: "2026-12-21",
    areas: ["GU"], articleIds: [], metrics: { clinicians: 3, cliniciansFeedEligible: 3, reposters: 0 } };
  const pool = [100, 90, 80, 70, 60, 50].map((rank, i) => card(`p${i + 1}`, rank, true));
  const edition = publish(payload({ moreCards: pool, regulatoryCards: [regulatory],
    breakingCards: [breaking("unreadable", false), breaking("readable", true)] }));
  assert.deepEqual(leads(edition), ["regulatory:fda-approval", "breaking:readable", "archive-p1", "archive-p2", "archive-p3"]);
  assert.ok(remainder(edition).includes("breaking:unreadable"), "the unreadable breaking paper stays in the edition");
});

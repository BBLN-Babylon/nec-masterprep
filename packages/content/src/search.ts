import referenceJson from "../../../content/reference/reference.json";
import articlesJson from "../../../content/articles/nec-2023-articles.json";
import { codeWording, articleRoot } from "./refs";
import type {
  CodeWordingEntry,
  NecArticle,
  RefQuickCard,
  RefTable,
  RefWalkthrough,
  ReferenceData,
} from "./types";

/* ---------------- Reference keyword search ----------------
 * Pete's ask (Dec 2026): "I want to be able to search for keywords. So if I'm
 * looking for the lighting load table, I could type in 'lighting load table'
 * and it would come up."
 *
 * The old search was a boolean filter: every word of the query had to appear
 * as a substring of the title/body/citation. That fails working electricians
 * two ways: there are no plain-language aliases (nobody's entry said
 * "lighting load table" — and the app didn't even carry Table 220.12), and
 * nothing is ranked, so the right answer is buried among its neighbors.
 *
 * This module scores every reference entry — quick-cards, tables,
 * walk-throughs, article summaries, and the "Code wording" must-know rules —
 * against the query:
 *   - every entry carries `keywords`: plain-language phrases and trade terms
 *     written by us (see types.ts). An exact alias match is the strongest
 *     signal after a section number.
 *   - a query that names a section ("250.122") boosts that entry to the top.
 *   - the full phrase ("box fill") outranks scattered single words.
 *   - remaining words are matched per field (keywords > title > citation >
 *     body), with light typo/prefix tolerance, and filler words ("how many",
 *     "what is") are ignored.
 */

/** The searchable shape of one reference entry. */
export interface SearchFields {
  keywords: string[];
  title: string;
  citation: string;
  body: string;
}

export function cardSearchFields(c: RefQuickCard): SearchFields {
  return { keywords: c.keywords, title: c.title, citation: c.citation, body: c.body };
}

export function tableSearchFields(t: RefTable): SearchFields {
  return {
    keywords: t.keywords,
    title: t.title,
    citation: t.citation,
    body: [t.note ?? "", t.columns.join(" "), t.rows.flat().join(" ")].join(" "),
  };
}

export function walkSearchFields(w: RefWalkthrough): SearchFields {
  return {
    keywords: w.keywords,
    title: w.title,
    citation: w.citation,
    body: [w.intro, ...w.steps, w.result].join(" "),
  };
}

export function articleSearchFields(a: NecArticle): SearchFields {
  return {
    keywords: a.keywords,
    title: a.title,
    citation: `Article ${a.article}`,
    body: [a.summary, ...a.keyNumbers.map((k) => `${k.label} ${k.value}`)].join(" "),
  };
}

export function ruleSearchFields(e: CodeWordingEntry): SearchFields {
  return {
    keywords: e.keywords,
    title: e.title,
    citation: e.section,
    body: [e.note, e.excerpt].join(" "),
  };
}

/* ---------------- Tokenizing ---------------- */

/** Lowercase word tokens; section numbers ("250.122") stay single tokens. */
export function searchWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ""))
    .filter(Boolean);
}

/** Filler words in natural questions — they carry no search signal. */
const STOPWORDS = new Set([
  "a", "an", "the", "of", "for", "to", "in", "on", "at", "by", "with",
  "how", "many", "much", "what", "is", "are", "do", "does", "did", "per",
  "and", "or", "i", "me", "my", "you", "your", "can", "could", "should",
  "need", "needs", "get", "use", "used", "using", "from", "into", "it",
  "its", "this", "that", "there", "when", "where", "which", "if",
]);

/**
 * Generic words that appear on nearly every entry ("table", "code"…). They
 * still score, but a match never *requires* them — "lighting load table"
 * must not fail just because an entry never says the word "table".
 */
const GENERIC = new Set([
  "table", "tables", "nec", "code", "section", "sections",
  "article", "articles", "rule", "rules",
]);

interface ParsedQuery {
  /** Query words with filler removed — the phrase we try to match whole. */
  content: string[];
  /** Content words a match must account for (generic words excluded). */
  required: string[];
  phrase: string;
}

function parseQuery(query: string): ParsedQuery {
  const content = searchWords(query).filter((w) => !STOPWORDS.has(w));
  return {
    content,
    required: content.filter((w) => !GENERIC.has(w)),
    phrase: content.join(" "),
  };
}

/** Normalized phrase form of any text (filler removed), for phrase compares. */
function phraseOf(text: string): string {
  return searchWords(text)
    .filter((w) => !STOPWORDS.has(w))
    .join(" ");
}

/* ---------------- Word matching (exact / prefix / one-typo) ---------------- */

function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** How well one query token matches a field's words: 1 exact, ~0.7 prefix, ~0.55 one typo, else 0. */
function tokenQuality(token: string, words: string[]): number {
  let best = 0;
  for (const w of words) {
    if (w === token) return 1;
    if (best < 0.7) {
      if (token.length >= 3 && w.startsWith(token)) best = 0.7;
      else if (w.length >= 4 && token.startsWith(w)) best = 0.7;
    }
    if (best < 0.55 && token.length >= 5 && w.length >= 4) {
      if (levenshtein(token, w, 1) <= 1) best = 0.55;
    }
  }
  return best;
}

/** Section-number tokens in a citation ("Table 250.122" -> ["250.122", "250122"]). */
function sectionTokens(citation: string): string[] {
  const out: string[] = [];
  for (const w of searchWords(citation)) {
    if (/^\d+(\.\d+)*$/.test(w)) {
      out.push(w, w.replace(/\./g, ""));
    }
  }
  return out;
}

/* ---------------- Scoring ---------------- */

const FIELD_WEIGHTS = { keywords: 14, title: 10, citation: 9, body: 3 } as const;
const SECTION_BOOST = 150;
const ALIAS_EXACT = 120;
const ALIAS_CONTAINS = 70;
const TITLE_PHRASE = 60;
const BODY_PHRASE = 20;

/**
 * Score one entry against a query. 0 means "not a match": an entry matches
 * when the query names its section, when the whole phrase lands in its
 * aliases or title, or when every required query word is found somewhere in
 * its fields.
 */
export function scoreSearchFields(query: string, fields: SearchFields): number {
  const q = parseQuery(query);
  if (q.content.length === 0) return 0;

  const kwWords = fields.keywords.flatMap((k) => searchWords(k));
  const titleWords = searchWords(fields.title);
  const citeWords = searchWords(fields.citation);
  const bodyWords = searchWords(fields.body);

  let score = 0;

  // The query names this entry's section number outright ("250.122", "220.12").
  const secs = sectionTokens(fields.citation);
  if (q.content.some((t) => secs.includes(t) || secs.includes(t.replace(/\./g, "")))) {
    score += SECTION_BOOST;
  }

  // Whole-phrase matches.
  const kwPhrases = fields.keywords.map(phraseOf).filter(Boolean);
  if (kwPhrases.some((p) => p === q.phrase)) score += ALIAS_EXACT;
  else if (kwPhrases.some((p) => p.includes(q.phrase) || q.phrase.includes(p))) {
    score += ALIAS_CONTAINS;
  }
  if (q.phrase && phraseOf(fields.title).includes(q.phrase)) score += TITLE_PHRASE;
  if (q.phrase && phraseOf(fields.body).includes(q.phrase)) score += BODY_PHRASE;

  // Per-word matches, best field wins.
  let allRequiredFound = q.required.length > 0;
  for (const token of q.content) {
    const best = Math.max(
      tokenQuality(token, kwWords) * FIELD_WEIGHTS.keywords,
      tokenQuality(token, titleWords) * FIELD_WEIGHTS.title,
      tokenQuality(token, citeWords) * FIELD_WEIGHTS.citation,
      tokenQuality(token, bodyWords) * FIELD_WEIGHTS.body
    );
    score += best;
    if (q.required.includes(token) && best === 0) allRequiredFound = false;
  }

  const isMatch =
    score >= SECTION_BOOST ||
    score >= ALIAS_CONTAINS ||
    score >= TITLE_PHRASE ||
    allRequiredFound;
  return isMatch ? Math.max(score, 1) : 0;
}

/* ---------------- The ranked index over the whole reference ---------------- */

export type ReferenceHitKind = "table" | "card" | "walk" | "article" | "rule";

export interface ReferenceHit {
  kind: ReferenceHitKind;
  /** Entry id; for articles the article field ("250", "300 & 310 & 314"). */
  id: string;
  title: string;
  /** Citation or section shown as the hit's badge. */
  citation: string;
  score: number;
}

/** Lower sorts first when scores tie: the artifact Pete asked for beats prose about it. */
const KIND_PRIORITY: Record<ReferenceHitKind, number> = {
  table: 0,
  card: 1,
  walk: 2,
  rule: 3,
  article: 4,
};

interface IndexedEntry extends ReferenceHit {
  fields: SearchFields;
}

let indexCache: IndexedEntry[] | null = null;

function buildIndex(): IndexedEntry[] {
  if (indexCache) return indexCache;
  const reference = referenceJson as unknown as ReferenceData;
  const articles = articlesJson as unknown as NecArticle[];
  const entries: IndexedEntry[] = [];

  for (const t of reference.tables) {
    entries.push({ kind: "table", id: t.id, title: t.title, citation: t.citation, score: 0, fields: tableSearchFields(t) });
  }
  for (const c of reference.quickCards) {
    entries.push({ kind: "card", id: c.id, title: c.title, citation: c.citation, score: 0, fields: cardSearchFields(c) });
  }
  for (const w of reference.walkthroughs) {
    entries.push({ kind: "walk", id: w.id, title: w.title, citation: w.citation, score: 0, fields: walkSearchFields(w) });
  }
  for (const e of codeWording) {
    entries.push({ kind: "rule", id: e.id, title: e.title, citation: e.section, score: 0, fields: ruleSearchFields(e) });
  }
  for (const a of articles) {
    entries.push({ kind: "article", id: a.article, title: `Article ${a.article} — ${a.title}`, citation: `Article ${a.article}`, score: 0, fields: articleSearchFields(a) });
  }

  indexCache = entries;
  return entries;
}

/** Best score any "Code wording" rule of a root article earns for a query. */
function bestRuleScore(query: string, root: string): number {
  let best = 0;
  for (const e of codeWording) {
    if (articleRoot(e.section) === root) {
      best = Math.max(best, scoreSearchFields(query, ruleSearchFields(e)));
    }
  }
  return best;
}

/**
 * Ranked search across the whole reference. Article summaries inherit most
 * of their best rule's score — the rule renders inside the article's card —
 * so an article surfaces when one of its must-know rules is the real hit.
 */
export function searchReference(query: string, limit = 8): ReferenceHit[] {
  if (!query.trim()) return [];
  const hits: ReferenceHit[] = [];
  for (const entry of buildIndex()) {
    let score = scoreSearchFields(query, entry.fields);
    if (entry.kind === "article") {
      const roots = entry.id.split(/\s*&\s*/);
      const ruleBest = Math.max(0, ...roots.map((r) => bestRuleScore(query, r)));
      score = Math.max(score, Math.floor(ruleBest * 0.85));
    }
    if (score > 0) {
      hits.push({ kind: entry.kind, id: entry.id, title: entry.title, citation: entry.citation, score });
    }
  }
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind] ||
      a.title.localeCompare(b.title)
  );
  return hits.slice(0, limit);
}

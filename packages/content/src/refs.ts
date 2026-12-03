import referenceJson from "../../../content/reference/reference.json";
import codeWordingJson from "../../../content/reference/code-wording.json";
import type { CodeWordingEntry, RefTable } from "./types";

export const codeWording: CodeWordingEntry[] = codeWordingJson as CodeWordingEntry[];

const tables = (referenceJson as { tables: RefTable[] }).tables;

/* ---------------- Table-reference linking ----------------
 * Systematic renderer-level matching: prose across lessons, questions,
 * article summaries, quick-cards and walk-throughs mentions tables in plain
 * text ("Table 310.16", "Chapter 9, Table 1", "Ch. 9 Table 8"). The matcher
 * finds those mentions, but a mention is only turned into a link when its
 * normalized citation exactly matches a table that exists in the reference
 * data — so mentions of tables we do not carry (e.g. Table 430.72(B)) stay
 * plain text and can never become false links.
 */

export function normalizeTableCitation(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/chapter/g, "ch")
    .replace(/[^a-z0-9()]/g, "");
}

const TABLE_ID_BY_KEY = new Map<string, string>(
  tables.map((t) => [normalizeTableCitation(t.citation), t.id])
);

/** Reference table id for a citation string, or undefined if we don't carry it. */
export function tableIdForCitation(citation: string): string | undefined {
  return TABLE_ID_BY_KEY.get(normalizeTableCitation(citation));
}

export const TABLE_REF_PATTERN =
  /(?:(?:Chapter\s+9|Ch\.\s*9),?\s+)?Table\s+\d+(?:\.\d+)*(?:\s*\([A-Za-z0-9]{1,3}\))*/gi;

export interface TextSegment {
  text: string;
  /** Set when this segment is a mention of a table we carry in the reference. */
  tableId?: string;
}

/** Split prose into plain segments and linkable table-mention segments. */
export function splitTableRefs(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const re = new RegExp(TABLE_REF_PATTERN.source, "gi");
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const tableId = tableIdForCitation(m[0]);
    if (!tableId) continue; // Mention of a table we don't carry: leave it in the plain run.
    if (m.index > last) segments.push({ text: text.slice(last, m.index) });
    segments.push({ text: m[0], tableId });
    last = m.index + m[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last) });
  return segments.length ? segments : [{ text }];
}

/** Unique reference table ids mentioned in a text, in order of appearance. */
export function findTableIds(text: string): string[] {
  const ids: string[] = [];
  for (const seg of splitTableRefs(text)) {
    if (seg.tableId && !ids.includes(seg.tableId)) ids.push(seg.tableId);
  }
  return ids;
}

/* ---------------- Code-wording matching ---------------- */

/** Root article number of a section string: "430.6(A)(1)" -> "430", "100" -> "100". */
export function articleRoot(section: string): string {
  return section.split(".")[0].replace(/[^0-9]/g, "") || section;
}

/** Callouts whose rule lives in the given root article (e.g. "210"). */
export function codeWordingForArticle(root: string): CodeWordingEntry[] {
  return codeWording.filter((e) => articleRoot(e.section) === root);
}

/**
 * Callouts relevant to a question's article field (e.g. "210.52", "430.6",
 * "100"): exact section matches first, then same-article matches.
 */
export function codeWordingForQuestion(
  articleField: string,
  limit = 2
): CodeWordingEntry[] {
  const root = articleRoot(articleField);
  const exact = codeWording.filter(
    (e) =>
      e.section === articleField ||
      e.section.startsWith(articleField + "(") ||
      e.section.startsWith(articleField + ".")
  );
  const sameArticle = codeWording.filter(
    (e) => !exact.includes(e) && articleRoot(e.section) === root
  );
  return [...exact, ...sameArticle].slice(0, limit);
}

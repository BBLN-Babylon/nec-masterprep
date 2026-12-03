import { articles, splitTableRefs, type CodeWordingEntry } from "@nec/content";
import type { RefPlace } from "../lib/nav";

/** Where a deep link should land in the Reference tab. */
export type RefKind = "table" | "card" | "walk" | "article";

export interface RefTarget {
  kind: RefKind;
  /** Table/card/walkthrough id, or the article field (e.g. "250", "300 & 310 & 314"). */
  id: string;
  nonce: number;
}

/**
 * Jump to a reference entry. `fromLabel` optionally names where the jump
 * starts ("Module 5: …", "Study — 250.122") so the Back button can say
 * exactly what it returns to; the nav layer falls back to a per-tab label.
 * `fromRef` optionally names the reference entry the jump starts from (for
 * jumps inside the Reference tab itself), so Back lands on that entry even
 * when it wasn't the last deep-link target.
 */
export type GoRef = (
  kind: RefKind,
  id: string,
  fromLabel?: string,
  fromRef?: RefPlace
) => void;

/** Jump from a reference entry to a lesson that uses it (forward flip). */
export type GoLesson = (lessonId: string, fromLabel: string) => void;

/** Free official read-only access to the NEC (NFPA Link). */
export const NFPA_NEC_URL =
  "https://www.nfpa.org/codes-and-standards/nfpa-70-standard-development/70";

/** DOM id for a reference entry, used for scroll + highlight on deep links. */
export function refDomId(kind: RefKind, id: string): string {
  return kind === "article" ? `ref-article-${articleAnchorId(id)}` : `ref-${kind}-${id}`;
}

/** Stable anchor slug for an article field like "300 & 310 & 314". */
export function articleAnchorId(articleField: string): string {
  return articleField.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Find the article-summary entry for an article number: exact match first,
 * then a combined entry (e.g. "300 & 310 & 314") that covers the number.
 */
export function findArticleEntry(num: string) {
  return (
    articles.find((a) => a.article === num) ??
    articles.find((a) => a.article.split(/\s*&\s*/).includes(num))
  );
}

/**
 * Prose with table mentions rendered as tappable links into the Reference
 * tab. Only mentions of tables the reference actually carries become links
 * (see splitTableRefs in @nec/content) — everything else stays plain text.
 */
export function RichText({
  text,
  onRef,
  fromLabel,
  fromRef,
}: {
  text: string;
  onRef: GoRef;
  fromLabel?: string;
  fromRef?: RefPlace;
}) {
  const segments = splitTableRefs(text);
  return (
    <>
      {segments.map((seg, i) =>
        seg.tableId ? (
          <button
            key={i}
            type="button"
            className="reflink"
            title="Open this table in the Reference section"
            onClick={() => onRef("table", seg.tableId!, fromLabel, fromRef)}
          >
            {seg.text} 📊
          </button>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </>
  );
}

/**
 * "Code wording" callout: a short verbatim excerpt of the operative NEC rule
 * (kept to one or two sentences — the NEC is NFPA-copyrighted), our own note
 * on why the phrase matters, and a one-tap link to the full official text in
 * NFPA's free online access.
 */
export function CodeWordingCallout({ entry }: { entry: CodeWordingEntry }) {
  return (
    <div className="codeword">
      <div className="codeword-head">
        📜 Code wording — NEC {entry.section} · {entry.title}
      </div>
      <blockquote className="codeword-quote">“{entry.excerpt}”</blockquote>
      <p className="codeword-note">{entry.note}</p>
      <a
        className="codeword-link"
        href={NFPA_NEC_URL}
        target="_blank"
        rel="noreferrer"
      >
        Read the full official text — free on NFPA Link ↗
      </a>
    </div>
  );
}

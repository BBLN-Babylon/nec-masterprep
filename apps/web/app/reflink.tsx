import { useState } from "react";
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

/**
 * Free official read-only access to the NEC: NFPA Link's free-access reader
 * for NFPA 70, 2023 edition. This is the front door of the free viewer — it
 * always opens at the start of the book. NFPA Link offers NO per-section
 * deep link for free access (investigated Dec 2026: the free-access route
 * takes only code + edition, renders scanned page images, and starts on
 * page 1; the per-section permalinks in the paid product key off internal
 * ids, not printed section numbers). So the callout below pairs this link
 * with the exact section number, a tap-to-copy button, and a search
 * instruction instead of pretending the link lands on the section.
 */
export const NFPA_NEC_URL =
  "https://link.nfpa.org/free-access/publications/70/2023";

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
 * One-line memory hook, shown wherever an answer or rule is revealed —
 * always WITH the explanation, never instead of it.
 */
export function MemoryHook({ hook }: { hook: string }) {
  if (!hook) return null;
  return (
    <p className="memoryhook">
      <span className="memoryhook-label">🧠 Remember it:</span> {hook}
    </p>
  );
}

/** Tap-to-copy button for an NEC section number (e.g. "250.122"). */
function CopySectionButton({ section }: { section: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(section);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" className="codeword-copy" onClick={copy}>
      {copied ? "✓ Copied" : `📋 Copy ${section}`}
    </button>
  );
}

/**
 * "Code wording" callout: a short verbatim excerpt of the operative NEC rule
 * (kept to one or two sentences — the NEC is NFPA-copyrighted), our own note
 * on why the phrase matters, a memory hook, and directions to the full
 * official text in NFPA's free online access. The free viewer cannot be
 * deep-linked to a section (see NFPA_NEC_URL), so the section number is
 * shown prominently with a copy button and a search instruction.
 */
export function CodeWordingCallout({ entry }: { entry: CodeWordingEntry }) {
  return (
    <div className="codeword">
      <div className="codeword-head">
        📜 Code wording — NEC {entry.section} · {entry.title}
      </div>
      <blockquote className="codeword-quote">“{entry.excerpt}”</blockquote>
      <p className="codeword-note">{entry.note}</p>
      <MemoryHook hook={entry.memoryHook} />
      <div className="codeword-actions">
        <span className="codeword-section">NEC {entry.section}</span>
        <CopySectionButton section={entry.section} />
      </div>
      <a
        className="codeword-link"
        href={NFPA_NEC_URL}
        target="_blank"
        rel="noreferrer"
      >
        Open the free NEC ↗
      </a>
      <p className="codeword-hint">
        The free viewer opens at the front of the book — once it loads, search{" "}
        <strong>{entry.section}</strong> in the viewer&apos;s search box to
        jump to this section. (A free NFPA account sign-in may be required.)
      </p>
    </div>
  );
}

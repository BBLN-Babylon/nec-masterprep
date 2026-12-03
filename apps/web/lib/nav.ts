/**
 * Navigation state for the flip back-and-forth UX (Phase 3).
 *
 * Pure logic only — no React, no DOM — so it can be unit-tested and safely
 * persisted. The shape lives in the localStorage store (see storage.ts) so a
 * refresh mid-flip restores the tab, the reference entry, and the Back stack
 * instead of stranding Pete on the wrong side of a jump.
 */

export type NavTab =
  | "lessons"
  | "study"
  | "exam"
  | "reference"
  | "calcs"
  | "glossary";

export type RefKind = "table" | "card" | "walk" | "article";

/** A reference entry, without the freshness nonce used to trigger scrolling. */
export interface RefPlace {
  kind: RefKind;
  id: string;
}

/** A reference entry plus a nonce: changing the nonce re-triggers the
 *  scroll/highlight effect in the Reference tab. */
export interface RefTarget extends RefPlace {
  nonce: number;
}

/** One stop on the Back stack: where Pete was when he jumped away. */
export interface NavPlace {
  tab: NavTab;
  /** Human label for the Back button, e.g. "Module 5: Overcurrent & Grounding". */
  label: string;
  /** Window scroll position when he left that tab. */
  scrollY: number;
  /** Reference entry he was on (only meaningful when tab === "reference"). */
  ref: RefPlace | null;
}

export interface NavState {
  tab: NavTab;
  refTarget: RefTarget | null;
  backStack: NavPlace[];
  /** Reference search text — kept so flipping away and back keeps the filter. */
  refQuery: string;
  /** Last scroll position per tab, restored on manual tab switches. */
  scrollByTab: Partial<Record<NavTab, number>>;
}

export const NAV_TABS: readonly NavTab[] = [
  "lessons",
  "study",
  "exam",
  "reference",
  "calcs",
  "glossary",
];

export const REF_KINDS: readonly RefKind[] = ["table", "card", "walk", "article"];

/** The Back stack is a study aid, not a history log — cap it. */
export const MAX_BACK_STACK = 20;

export const DEFAULT_NAV: NavState = {
  tab: "lessons",
  refTarget: null,
  backStack: [],
  refQuery: "",
  scrollByTab: {},
};

export function isNavTab(v: unknown): v is NavTab {
  return typeof v === "string" && (NAV_TABS as readonly string[]).includes(v);
}

export function isRefKind(v: unknown): v is RefKind {
  return typeof v === "string" && (REF_KINDS as readonly string[]).includes(v);
}

function validScroll(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
}

export function sanitizeRefPlace(raw: unknown): RefPlace | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { kind?: unknown; id?: unknown };
  if (!isRefKind(r.kind) || typeof r.id !== "string" || !r.id) return null;
  return { kind: r.kind, id: r.id };
}

export function sanitizeRefTarget(raw: unknown): RefTarget | null {
  const place = sanitizeRefPlace(raw);
  if (!place) return null;
  const nonce = (raw as { nonce?: unknown }).nonce;
  return {
    ...place,
    nonce: typeof nonce === "number" && Number.isFinite(nonce) ? nonce : 0,
  };
}

export function sanitizePlace(raw: unknown): NavPlace | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as {
    tab?: unknown;
    label?: unknown;
    scrollY?: unknown;
    ref?: unknown;
  };
  if (!isNavTab(r.tab)) return null;
  return {
    tab: r.tab,
    label: typeof r.label === "string" && r.label ? r.label : "Back",
    scrollY: validScroll(r.scrollY),
    ref: r.tab === "reference" ? sanitizeRefPlace(r.ref) : null,
  };
}

/**
 * Defensively rebuild a NavState from whatever was in localStorage. Anything
 * missing or malformed falls back to defaults field by field — a corrupt nav
 * blob must never cost Pete his study progress or crash the app.
 */
export function sanitizeNav(raw: unknown): NavState {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_NAV };
  const r = raw as {
    tab?: unknown;
    refTarget?: unknown;
    backStack?: unknown;
    refQuery?: unknown;
    scrollByTab?: unknown;
  };
  const scrollByTab: Partial<Record<NavTab, number>> = {};
  if (r.scrollByTab && typeof r.scrollByTab === "object") {
    for (const [k, v] of Object.entries(r.scrollByTab)) {
      if (isNavTab(k)) scrollByTab[k] = validScroll(v);
    }
  }
  return {
    tab: isNavTab(r.tab) ? r.tab : DEFAULT_NAV.tab,
    refTarget: sanitizeRefTarget(r.refTarget),
    backStack: Array.isArray(r.backStack)
      ? r.backStack
          .map(sanitizePlace)
          .filter((p): p is NavPlace => p !== null)
          .slice(-MAX_BACK_STACK)
      : [],
    refQuery: typeof r.refQuery === "string" ? r.refQuery : "",
    scrollByTab,
  };
}

/** Snapshot of where Pete is right now, ready to push onto the Back stack. */
export function currentPlace(nav: NavState, label: string, scrollY: number): NavPlace {
  return {
    tab: nav.tab,
    label,
    scrollY: validScroll(scrollY),
    ref:
      nav.tab === "reference" && nav.refTarget
        ? { kind: nav.refTarget.kind, id: nav.refTarget.id }
        : null,
  };
}

/** Push a place, dropping the oldest stops beyond MAX_BACK_STACK. */
export function pushPlace(stack: NavPlace[], place: NavPlace): NavPlace[] {
  return [...stack, place].slice(-MAX_BACK_STACK);
}

/** Pop the most recent place. Returns null when the stack is empty. */
export function popPlace(
  stack: NavPlace[]
): { place: NavPlace; stack: NavPlace[] } | null {
  if (stack.length === 0) return null;
  return { place: stack[stack.length - 1], stack: stack.slice(0, -1) };
}

/** True when a stored place points at the reference entry already on screen —
 *  going Back to it should restore the exact scroll spot, not re-scroll to
 *  the top of the entry. */
export function isSameRef(
  a: RefPlace | null | undefined,
  b: RefPlace | null | undefined
): boolean {
  return !!a && !!b && a.kind === b.kind && a.id === b.id;
}

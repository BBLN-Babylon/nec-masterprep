export interface NecArticle {
  article: string;
  title: string;
  chapter: number;
  examWeight: string;
  summary: string;
  keyNumbers: { label: string; value: string }[];
  /**
   * Plain-language search aliases: the phrases a working electrician would
   * actually type ("lighting load table", "how deep do i bury it"). Original
   * wording, written by us — never NEC text. The reference search ranks these
   * above body text, and a test enforces that every entry carries them.
   */
  keywords: string[];
}

export interface NecLesson {
  id: string;
  number: number;
  title: string;
  articles: string[];
  essentials: string[];
  examTrap: string;
  workedExample: string;
}

/**
 * PSI Ohio Electrical Contractor content outline categories, with the number
 * of scored questions per category on the 100-question exam.
 */
export const PSI_CATEGORIES = [
  "General Knowledge",
  "Services, Feeders & Branch Circuits",
  "Grounding & Bonding",
  "Conductors & Cables",
  "Raceways, Boxes & Panelboards",
  "Motors & Generators",
  "Transformers & Equipment",
  "Special Occupancies",
  "Control Devices",
  "Utilization Equipment",
] as const;

export type PsiCategory = (typeof PSI_CATEGORIES)[number];

/** Scored questions per category on the real 100-question PSI exam. */
export const PSI_CATEGORY_WEIGHTS: Record<PsiCategory, number> = {
  "General Knowledge": 10,
  "Services, Feeders & Branch Circuits": 16,
  "Grounding & Bonding": 8,
  "Conductors & Cables": 12,
  "Raceways, Boxes & Panelboards": 10,
  "Motors & Generators": 12,
  "Transformers & Equipment": 12,
  "Special Occupancies": 12,
  "Control Devices": 8,
  "Utilization Equipment": 8,
};

export interface NecQuestion {
  id: string;
  moduleId: string;
  article: string;
  /** PSI content-outline category — drives mock-exam mix and score breakdown. */
  category: PsiCategory;
  prompt: string;
  choices: string[];
  answerIndex: number;
  typedAnswer: string;
  citation: string;
  explanation: string;
  /**
   * One-line memory hook (mnemonic, rhyme, image, or trade-flavored trick),
   * written by us and specific to this question's answer. Shown with the
   * explanation wherever the answer is revealed. A test enforces that every
   * question carries one.
   */
  memoryHook: string;
}

export interface GlossaryTerm {
  id: string;
  term: string;
  definition: string;
  citation: string;
}

/* ---------------- Reference section data ---------------- */

export interface RefQuickCard {
  id: string;
  title: string;
  /** Plain-English how-to / rule summary, in our own words. */
  body: string;
  citation: string;
  /** Plain-language search aliases (see NecArticle.keywords). */
  keywords: string[];
}

export interface RefTable {
  id: string;
  title: string;
  citation: string;
  /** Coverage note, e.g. "Most-used rows". */
  note?: string;
  columns: string[];
  rows: string[][];
  /** Plain-language search aliases (see NecArticle.keywords). */
  keywords: string[];
}

export interface RefWalkthrough {
  id: string;
  title: string;
  citation: string;
  intro: string;
  steps: string[];
  result: string;
  /** Plain-language search aliases (see NecArticle.keywords). */
  keywords: string[];
}

export interface ReferenceData {
  quickCards: RefQuickCard[];
  tables: RefTable[];
  walkthroughs: RefWalkthrough[];
}

/**
 * "Code wording" callout: a SHORT verbatim excerpt of one operative NEC rule
 * (one to two sentences maximum — the load-bearing phrase an exam question
 * turns on), with citation and an original-wording note. Full text is read in
 * NFPA's free official online access, linked from the UI. The NEC is
 * NFPA-copyrighted, so excerpts are kept deliberately minimal.
 */
export interface CodeWordingEntry {
  id: string;
  /** NEC section, e.g. "210.52" or "430.6(A)(1)". Root article = text before the first ".". */
  section: string;
  title: string;
  excerpt: string;
  /** Original-wording explanation of why the phrase matters / the trap it sets. */
  note: string;
  /**
   * One-line memory hook (mnemonic, rhyme, image, or trade-flavored trick),
   * written by us and specific to this rule. Shown inside the callout. A test
   * enforces that every entry carries one.
   */
  memoryHook: string;
  /** Plain-language search aliases (see NecArticle.keywords). */
  keywords: string[];
}

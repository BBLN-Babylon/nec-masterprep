"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  lessons,
  questions,
  articles,
  glossary,
  reference,
  codeWording,
  codeWordingForArticle,
  codeWordingForQuestion,
  findTableIds,
  searchReference,
  scoreSearchFields,
  cardSearchFields,
  tableSearchFields,
  walkSearchFields,
  articleSearchFields,
  ruleSearchFields,
  type ReferenceHit,
  lessonsForArticle,
  lessonsForTable,
  lessonsForCitation,
  PSI_CATEGORY_WEIGHTS,
  type NecQuestion,
  type LessonRef,
} from "@nec/content";
import {
  scheduleCard,
  createInitialCardState,
  autoGradeFromLatency,
  buildDueQueue,
  buildMockExam,
  gradeExam,
  shuffleChoices,
  checkTypedAnswer,
  calcContinuousCircuitAmps,
  calcBoxFillCuIn,
  calcVoltageDrop,
  calcMotorSizing,
  smallestStandardBox,
  type CardScheduleState,
  type SM2Rating,
  type ExamGrade,
} from "@nec/assessment";
import { usePersistedState, recordAnswer, type PersistedState } from "../lib/storage";
import {
  currentPlace,
  isSameRef,
  popPlace,
  pushPlace,
  type NavPlace,
  type NavState,
  type NavTab,
  type RefPlace,
} from "../lib/nav";
import {
  RichText,
  CodeWordingCallout,
  MemoryHook,
  findArticleEntry,
  refDomId,
  type GoRef,
  type GoLesson,
  type RefTarget,
} from "./reflink";
import ThemeToggle from "./ThemeToggle";

type Tab = NavTab;
type StudyMode = "quiz" | "cards" | "typed";

interface Served {
  q: NecQuestion;
  choices: string[];
  correctIdx: number;
  servedAt: number;
}

function serve(q: NecQuestion): Served {
  const s = shuffleChoices(q);
  return { q, choices: s.choices, correctIdx: s.shuffledAnswerIndex, servedAt: Date.now() };
}

const DAY_MS = 86_400_000;

/** Fallback Back-button label per tab, when a jump didn't name its source. */
const TAB_LABELS: Record<Tab, string> = {
  lessons: "Lessons",
  study: "Study",
  exam: "Mock exam",
  reference: "Reference",
  calcs: "Calculators",
  glossary: "Glossary",
};

/** Back-button label for a reference entry ("Table 250.122", "Art. 250 summary"). */
function refPlaceLabel(place: RefPlace): string {
  switch (place.kind) {
    case "table":
      return reference.tables.find((t) => t.id === place.id)?.citation ?? "Reference table";
    case "card":
      return reference.quickCards.find((c) => c.id === place.id)?.title ?? "Quick-card";
    case "walk":
      return reference.walkthroughs.find((w) => w.id === place.id)?.title ?? "Walk-through";
    case "article":
      return `Art. ${place.id} summary`;
  }
}

export default function HomePage() {
  const { state, setState, loaded } = usePersistedState();
  const { examDate, schedules, history } = state;
  const nav = state.nav;
  const tab = nav.tab;
  const refTarget = nav.refTarget;
  const backStack = nav.backStack;

  /** Tabs mounted at least once. Visited tabs stay mounted (hidden) so their
   *  state — study session, reference search, calculator inputs — survives
   *  flipping back and forth. */
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set<Tab>(["lessons"]));
  const [lessonTarget, setLessonTarget] = useState<{ id: string; nonce: number } | null>(null);
  /** Scroll handling for the next tab switch: an exact position to restore
   *  (Back), or a flag that a deep-link scroll will position the page. */
  const pendingScroll = useRef<number | null>(null);
  const suppressRestore = useRef(false);

  const setNav = (fn: (n: NavState) => NavState) =>
    setState((p) => ({ ...p, nav: fn(p.nav) }));

  const markVisited = (t: Tab) =>
    setVisited((v) => (v.has(t) ? v : new Set(v).add(t)));

  // After a refresh, the restored tab counts as visited so it mounts.
  useEffect(() => {
    if (loaded) markVisited(nav.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  // Restore the incoming tab's scroll position after a switch — unless a
  // deep link (reference/lesson target) is about to scroll to its entry.
  useEffect(() => {
    if (!loaded) return;
    let y: number | null = null;
    if (pendingScroll.current !== null) {
      y = pendingScroll.current;
      pendingScroll.current = null;
      suppressRestore.current = false;
    } else if (suppressRestore.current) {
      suppressRestore.current = false;
    } else {
      y = nav.scrollByTab[tab] ?? 0;
    }
    if (y === null) return;
    const target = y;
    const raf = requestAnimationFrame(() => window.scrollTo(0, target));
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, loaded]);

  /** Manual tab switch: remember where this tab was scrolled to. */
  function switchTab(next: Tab) {
    if (next === tab) return;
    const y = window.scrollY;
    setNav((n) => ({
      ...n,
      tab: next,
      scrollByTab: { ...n.scrollByTab, [n.tab]: y },
    }));
    markVisited(next);
  }

  /**
   * Deep link into the Reference tab. The current place is pushed onto the
   * Back stack first, so the Reference view's Back button returns Pete to
   * exactly where he jumped from.
   */
  const goRef: GoRef = (kind, id, fromLabel, fromRef) => {
    const y = window.scrollY;
    setNav((n) => {
      const label =
        fromLabel ??
        (n.tab === "reference" && n.refTarget
          ? refPlaceLabel(n.refTarget)
          : TAB_LABELS[n.tab]);
      const place = currentPlace(n, label, y);
      // A jump that starts from a specific reference entry returns to that
      // entry, even if it wasn't the last deep-link target.
      if (fromRef) place.ref = fromRef;
      return {
        ...n,
        tab: "reference",
        refTarget: { kind, id, nonce: Date.now() },
        backStack: pushPlace(n.backStack, place),
        scrollByTab: { ...n.scrollByTab, [n.tab]: y },
      };
    });
    suppressRestore.current = true;
    markVisited("reference");
  };

  /** Forward flip: from a reference entry to a lesson that uses it. Pushes
   *  the reference place so Back returns to the same entry. */
  const goLesson: GoLesson = (lessonId, fromLabel) => {
    const y = window.scrollY;
    setNav((n) => ({
      ...n,
      tab: "lessons",
      backStack: pushPlace(n.backStack, currentPlace(n, fromLabel, y)),
      scrollByTab: { ...n.scrollByTab, [n.tab]: y },
    }));
    setLessonTarget({ id: lessonId, nonce: Date.now() });
    suppressRestore.current = true;
    markVisited("lessons");
  };

  /** Pop the Back stack: restore the tab, the reference entry (if any), and
   *  the exact scroll position Pete left from. */
  function goBack() {
    const popped = popPlace(nav.backStack);
    if (!popped) return;
    const place: NavPlace = popped.place;
    const y = window.scrollY;
    const sameRef =
      place.tab === "reference" && isSameRef(place.ref, nav.refTarget);
    setNav((n) => ({
      ...n,
      tab: place.tab,
      backStack: popped.stack,
      refTarget:
        place.tab === "reference" && place.ref && !sameRef
          ? { ...place.ref, nonce: Date.now() }
          : n.refTarget,
      scrollByTab: { ...n.scrollByTab, [n.tab]: y },
    }));
    markVisited(place.tab);
    if (place.tab === "reference" && place.ref && !sameRef) {
      // The Reference tab's own effect scrolls to the restored entry.
      suppressRestore.current = true;
    } else {
      pendingScroll.current = place.scrollY;
    }
  }

  const due = useMemo(
    () => buildDueQueue(questions.map((q) => q.id), schedules),
    [schedules]
  );
  const totals = useMemo(() => {
    let attempts = 0;
    let correct = 0;
    for (const h of Object.values(history)) {
      attempts += h.attempts;
      correct += h.correct;
    }
    return { attempts, correct };
  }, [history]);
  const daysToExam = examDate
    ? Math.ceil((new Date(`${examDate}T12:00:00`).getTime() - Date.now()) / DAY_MS)
    : null;
  /** Readiness shown when no exam date is booked: share of the bank whose
   *  most recent recorded answer was correct. */
  const mastered = useMemo(
    () => questions.filter((q) => history[q.id]?.lastResult).length,
    [history]
  );
  const masteryPct = questions.length
    ? Math.round((mastered / questions.length) * 100)
    : 0;

  return (
    <main className="container">
      <header className="header">
        <div>
          <h1>⚡ NEC 2023 MasterPrep</h1>
          <p style={{ color: "var(--muted)" }}>
            Ohio OCILB &amp; Journeyman Study Platform — SM-2 spaced repetition, timed mock
            exams, and a full NEC reference
          </p>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 14, color: "var(--text-2)" }}>
            Target Exam Date <span style={{ color: "var(--faint)" }}>(optional — set it when you book)</span>:
          </span>
          <input
            type="date"
            value={examDate ?? ""}
            onChange={(e) =>
              setState((p) => ({ ...p, examDate: e.target.value || null }))
            }
          />
          {examDate && (
            <button
              className="btn"
              style={{ minHeight: 32, padding: "4px 10px" }}
              onClick={() => setState((p) => ({ ...p, examDate: null }))}
            >
              Clear
            </button>
          )}
        </label>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 14, color: "var(--text-2)" }}>Theme:</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="statbar">
        {daysToExam !== null ? (
          <span>
            📅 <strong>{Number.isNaN(daysToExam) ? "—" : daysToExam}</strong> days to exam
          </span>
        ) : (
          <span>
            📈 Readiness: <strong>{loaded ? `${masteryPct}%` : "…"}</strong> of the bank
            mastered ({mastered}/{questions.length} last answered correctly)
            {state.lastExam
              ? ` · last mock ${state.lastExam.percent}%`
              : " · no mock exam yet"}
          </span>
        )}
        <span>
          🔁 <strong>{loaded ? due.dueCount : "…"}</strong> cards due today
        </span>
        <span>
          🆕 <strong>{loaded ? due.newIds.length : "…"}</strong> new cards
        </span>
        <span>
          🎯{" "}
          <strong>
            {totals.attempts ? Math.round((totals.correct / totals.attempts) * 100) : "—"}%
          </strong>{" "}
          all-time accuracy ({totals.attempts} answered)
        </span>
        {state.lastExam && (
          <span>
            📝 Last mock: <strong>{state.lastExam.percent}%</strong> (
            {state.lastExam.passed ? "PASS" : "not yet"})
          </span>
        )}
      </div>

      <nav className="tabs">
        <button className={`btn ${tab === "lessons" ? "active" : ""}`} onClick={() => switchTab("lessons")}>
          1. Lessons ({lessons.length})
        </button>
        <button className={`btn ${tab === "study" ? "active" : ""}`} onClick={() => switchTab("study")}>
          2. Study ({questions.length} Qs{loaded && due.dueCount ? ` · ${due.dueCount} due` : ""})
        </button>
        <button className={`btn ${tab === "exam" ? "active" : ""}`} onClick={() => switchTab("exam")}>
          3. Mock Exam
        </button>
        <button className={`btn ${tab === "reference" ? "active" : ""}`} onClick={() => switchTab("reference")}>
          4. Reference
        </button>
        <button className={`btn ${tab === "calcs" ? "active" : ""}`} onClick={() => switchTab("calcs")}>
          5. Calculators
        </button>
        <button className={`btn ${tab === "glossary" ? "active" : ""}`} onClick={() => switchTab("glossary")}>
          6. Glossary ({glossary.length})
        </button>
      </nav>

      {backStack.length > 0 && (
        <div className="backbar">
          <button type="button" className="btn backbtn" onClick={goBack}>
            ← Back to {backStack[backStack.length - 1].label}
          </button>
        </div>
      )}

      {visited.has("lessons") && (
        <div style={tab === "lessons" ? undefined : { display: "none" }}>
          <LessonsTab onRef={goRef} target={lessonTarget} />
        </div>
      )}
      {visited.has("study") && (
        <div style={tab === "study" ? undefined : { display: "none" }}>
          <StudyTab
            active={tab === "study"}
            loaded={loaded}
            examDate={examDate}
            schedules={schedules}
            onRef={goRef}
            applyGrade={(qid, next, correct) => {
              setState((p) => {
                const withSchedule = {
                  ...p,
                  schedules: { ...p.schedules, [qid]: next },
                };
                return correct === null ? withSchedule : recordAnswer(withSchedule, qid, correct);
              });
            }}
          />
        </div>
      )}
      {visited.has("exam") && (
        <div style={tab === "exam" ? undefined : { display: "none" }}>
          <ExamTab
            onRef={goRef}
            onFinish={(summary, results) => {
              setState((p) => {
                let next: PersistedState = { ...p, lastExam: summary };
                for (const r of results) next = recordAnswer(next, r.qid, r.correct);
                return next;
              });
            }}
          />
        </div>
      )}
      {visited.has("reference") && (
        <div style={tab === "reference" ? undefined : { display: "none" }}>
          <ReferenceTab
            target={refTarget}
            onRef={goRef}
            query={nav.refQuery}
            onQueryChange={(q) => setNav((n) => ({ ...n, refQuery: q }))}
            onLesson={goLesson}
          />
        </div>
      )}
      {visited.has("calcs") && (
        <div style={tab === "calcs" ? undefined : { display: "none" }}>
          <CalcsTab />
        </div>
      )}
      {visited.has("glossary") && (
        <div style={tab === "glossary" ? undefined : { display: "none" }}>
          <GlossaryTab />
        </div>
      )}
    </main>
  );
}

/* ---------------- Lessons ---------------- */

function LessonsTab({
  onRef,
  target,
}: {
  onRef: GoRef;
  target: { id: string; nonce: number } | null;
}) {
  // Forward flip landing: scroll to the lesson a reference entry pointed at.
  useEffect(() => {
    if (!target) return;
    const el = document.getElementById(`lesson-${target.id}`);
    if (el) {
      const t = setTimeout(
        () => el.scrollIntoView({ behavior: "smooth", block: "start" }),
        80
      );
      return () => clearTimeout(t);
    }
  }, [target]);

  const countByModule = useMemo(() => {
    const m = new Map<string, number>();
    for (const q of questions) m.set(q.moduleId, (m.get(q.moduleId) ?? 0) + 1);
    return m;
  }, []);
  const tableById = useMemo(() => new Map(reference.tables.map((t) => [t.id, t])), []);

  return (
    <div>
      {lessons.map((lesson) => {
        const lessonText = [
          ...lesson.essentials,
          lesson.workedExample,
          lesson.examTrap,
        ].join(" ");
        const relatedTables = findTableIds(lessonText)
          .map((id) => tableById.get(id)!)
          .filter(Boolean)
          .slice(0, 5);
        const roots = lesson.articles.filter((a) => /^\d+$/.test(a));
        const citesRoot = (citation: string) =>
          citation
            .split(/[\s;,]+/)
            .some((tok) => roots.includes(tok.split(".")[0].replace(/[^0-9]/g, "")));
        const relatedCards = reference.quickCards
          .filter((c) => citesRoot(c.citation))
          .slice(0, 3);
        const relatedWalks = reference.walkthroughs
          .filter((w) => citesRoot(w.citation))
          .slice(0, 2);
        const callouts = roots.flatMap((r) => codeWordingForArticle(r));
        const here = `Module ${lesson.number}: ${lesson.title}`;
        return (
          <section
            className={`card ${target?.id === lesson.id ? "targeted" : ""}`}
            key={lesson.id}
            id={`lesson-${lesson.id}`}
          >
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, gap: 8, flexWrap: "wrap" }}>
              <h2>
                Module {lesson.number}: {lesson.title}
              </h2>
              <span>
                <span className="badge">{countByModule.get(lesson.id) ?? 0} questions</span>
              </span>
            </div>
            <div className="refchips" style={{ marginBottom: 10 }}>
              <span style={{ color: "var(--muted)", fontSize: 13 }}>Read the summary:</span>
              {lesson.articles.map((a) =>
                a === "Ch. 9" ? (
                  <button
                    key={a}
                    type="button"
                    className="refchip"
                    onClick={() => onRef("table", "t-ch9t1", here)}
                  >
                    📊 Ch. 9 Tables
                  </button>
                ) : findArticleEntry(a) ? (
                  <button
                    key={a}
                    type="button"
                    className="refchip"
                    onClick={() => onRef("article", findArticleEntry(a)!.article, here)}
                  >
                    📖 Art. {a} summary
                  </button>
                ) : (
                  <span key={a} className="badge">
                    Art. {a}
                  </span>
                )
              )}
            </div>
            <div className="reading">
              <ul style={{ paddingLeft: 20, marginBottom: 10 }}>
                {lesson.essentials.map((pt, idx) => (
                  <li key={idx} style={{ marginBottom: 4 }}>
                    <RichText text={pt} onRef={onRef} fromLabel={here} />
                  </li>
                ))}
              </ul>
              <p style={{ color: "var(--link)" }}>
                <strong>Worked Example:</strong> <RichText text={lesson.workedExample} onRef={onRef} fromLabel={here} />
              </p>
              <div className="trap">
                <strong>Exam Trap:</strong> <RichText text={lesson.examTrap} onRef={onRef} fromLabel={here} />
              </div>
            </div>
            {(relatedTables.length > 0 || relatedCards.length > 0 || relatedWalks.length > 0) && (
              <div className="refchips" style={{ marginTop: 12 }}>
                <span style={{ color: "var(--muted)", fontSize: 13 }}>Jump to reference:</span>
                {relatedTables.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="refchip"
                    onClick={() => onRef("table", t.id, here)}
                  >
                    📊 {t.citation}
                  </button>
                ))}
                {relatedCards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="refchip"
                    onClick={() => onRef("card", c.id, here)}
                  >
                    ⚡ {c.title}
                  </button>
                ))}
                {relatedWalks.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className="refchip"
                    onClick={() => onRef("walk", w.id, here)}
                  >
                    🧮 {w.title}
                  </button>
                ))}
              </div>
            )}
            {callouts.map((entry) => (
              <CodeWordingCallout key={entry.id} entry={entry} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

/* ---------------- Glossary ---------------- */

function GlossaryTab() {
  const [query, setQuery] = useState("");
  const terms = glossary.filter(
    (g) =>
      !query ||
      g.term.toLowerCase().includes(query.toLowerCase()) ||
      g.definition.toLowerCase().includes(query.toLowerCase())
  );
  return (
    <div>
      <input
        placeholder="Search definitions…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: "100%", marginBottom: 16, padding: 12 }}
      />
      {terms.map((g) => (
        <section className="card" key={g.id} style={{ padding: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <strong>{g.term}</strong>
            <span className="badge">{g.citation}</span>
          </div>
          <p className="reading" style={{ color: "var(--text-2)", marginTop: 6 }}>{g.definition}</p>
        </section>
      ))}
      {terms.length === 0 && <p style={{ color: "var(--muted)" }}>No terms match “{query}”.</p>}
    </div>
  );
}

/* ---------------- Study (quiz / flashcards / typed recall) ---------------- */

function StudyTab({
  active,
  loaded,
  examDate,
  schedules,
  onRef,
  applyGrade,
}: {
  /** False while another tab is on screen (this tab stays mounted): the
   *  keyboard shortcuts must not answer questions Pete can't see. */
  active: boolean;
  loaded: boolean;
  examDate: string | null;
  schedules: Record<string, CardScheduleState>;
  onRef: GoRef;
  applyGrade: (qid: string, next: CardScheduleState, correct: boolean | null) => void;
}) {
  const [mode, setMode] = useState<StudyMode>("quiz");
  const [queue, setQueue] = useState<string[] | null>(null);
  const [pos, setPos] = useState(0);
  const [served, setServed] = useState<Served | null>(null);
  const [phase, setPhase] = useState<"answering" | "feedback">("answering");
  const [selected, setSelected] = useState<number | null>(null);
  const [typedInput, setTypedInput] = useState("");
  const [typedCorrect, setTypedCorrect] = useState<boolean | null>(null);
  const [session, setSession] = useState({ answered: 0, correct: 0 });
  const pendingRating = useRef<SM2Rating>(3);

  const questionById = useMemo(() => new Map(questions.map((q) => [q.id, q])), []);

  function buildQueue(from: Record<string, CardScheduleState>): string[] {
    const dq = buildDueQueue(questions.map((q) => q.id), from);
    if (dq.orderedIds.length > 0) return dq.orderedIds;
    // Everything is scheduled in the future: review earliest-due first.
    return questions
      .map((q) => q.id)
      .sort((a, b) => (from[a]?.dueDate ?? 0) - (from[b]?.dueDate ?? 0));
  }

  function startSession(from: Record<string, CardScheduleState>) {
    const ids = buildQueue(from);
    setQueue(ids);
    setPos(0);
    setSession({ answered: 0, correct: 0 });
    present(ids, 0);
  }

  function present(ids: string[], index: number) {
    const q = questionById.get(ids[index]);
    if (!q) {
      setServed(null);
      return;
    }
    setServed(serve(q));
    setPhase("answering");
    setSelected(null);
    setTypedInput("");
    setTypedCorrect(null);
  }

  useEffect(() => {
    if (loaded && queue === null) startSession(schedules);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  function gradeAndNext(rating: SM2Rating, correct: boolean | null) {
    if (!served || !queue) return;
    const current = schedules[served.q.id] ?? createInitialCardState(served.q.id);
    const next = scheduleCard(current, rating, examDate);
    applyGrade(served.q.id, next, correct);
    if (correct !== null) {
      setSession((s) => ({
        answered: s.answered + 1,
        correct: s.correct + (correct ? 1 : 0),
      }));
    }
    const nextPos = pos + 1;
    setPos(nextPos);
    if (nextPos < queue.length) present(queue, nextPos);
    else setServed(null);
  }

  function pickChoice(idx: number) {
    if (!served || phase !== "answering") return;
    const correct = idx === served.correctIdx;
    const elapsed = (Date.now() - served.servedAt) / 1000;
    pendingRating.current = autoGradeFromLatency(correct, elapsed);
    setSelected(idx);
    setPhase("feedback");
  }

  function checkTyped() {
    if (!served || phase !== "answering") return;
    const correct = checkTypedAnswer(typedInput, served.q.typedAnswer);
    const elapsed = (Date.now() - served.servedAt) / 1000;
    pendingRating.current = autoGradeFromLatency(correct, elapsed);
    setTypedCorrect(correct);
    setPhase("feedback");
  }

  // Keyboard: Space reveals in card mode; 1–4 pick answers / rate recall.
  // The tab stays mounted while hidden, so ignore keys unless it's on screen.
  useEffect(() => {
    if (!served || !active) return;
    function onKey(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (mode === "cards") {
        if (e.code === "Space" && phase === "answering") {
          e.preventDefault();
          setPhase("feedback");
        } else if (phase === "feedback" && ["1", "2", "3", "4"].includes(e.key)) {
          gradeAndNext(Number(e.key) as SM2Rating, null);
        }
      } else if (mode === "quiz" && phase === "answering" && ["1", "2", "3", "4"].includes(e.key)) {
        pickChoice(Number(e.key) - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!loaded) return <p style={{ color: "var(--muted)" }}>Loading your saved progress…</p>;

  const dueCount = queue
    ? queue.filter((id) => !schedules[id] || schedules[id].dueDate <= Date.now()).length
    : 0;

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <button className={`btn ${mode === "quiz" ? "active" : ""}`} onClick={() => setMode("quiz")}>
          Quiz (pick the answer)
        </button>
        <button className={`btn ${mode === "cards" ? "active" : ""}`} onClick={() => setMode("cards")}>
          Flashcards (self-grade)
        </button>
        <button className={`btn ${mode === "typed" ? "active" : ""}`} onClick={() => setMode("typed")}>
          Typed Recall (checked)
        </button>
        <button className="btn" onClick={() => startSession(schedules)}>
          ↻ New session
        </button>
      </div>

      {queue && (
        <p style={{ color: "var(--muted)", marginBottom: 12 }}>
          {served ? (
            <>
              Card {pos + 1} of {queue.length} · session: {session.answered} answered,{" "}
              {session.correct} correct
              {session.answered ? ` (${Math.round((session.correct / session.answered) * 100)}%)` : ""}
            </>
          ) : (
            <>Session complete — {session.answered} answered, {session.correct} correct.</>
          )}
        </p>
      )}

      {!served && queue && (
        <section className="card">
          <h2 style={{ marginBottom: 8 }}>🎉 Queue cleared</h2>
          <p className="reading" style={{ color: "var(--text-2)", marginBottom: 12 }}>
            You worked through every due and new card in this session. Reviews will reappear here
            as their SM-2 due dates arrive ({dueCount} currently due).
          </p>
          <button className="btn primary" onClick={() => startSession(schedules)}>
            Study again (earliest-due first)
          </button>
        </section>
      )}

      {served && (
        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 8, flexWrap: "wrap" }}>
            <span className="badge">{served.q.citation}</span>
            <span className="badge">{served.q.category}</span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>
              Interval: {(schedules[served.q.id] ?? createInitialCardState(served.q.id)).interval}d ·
              Ease: {(schedules[served.q.id] ?? createInitialCardState(served.q.id)).efactor}
            </span>
          </div>
          <h2 style={{ marginBottom: 16 }}>{served.q.prompt}</h2>

          {mode === "quiz" && (
            <div style={{ display: "grid", gap: 12 }}>
              {served.choices.map((choice, idx) => {
                let cls = "choice";
                if (phase === "feedback") {
                  if (idx === served.correctIdx) cls += " correct";
                  else if (idx === selected) cls += " wrong";
                }
                return (
                  <button key={idx} className={cls} onClick={() => pickChoice(idx)} disabled={phase === "feedback"}>
                    <strong>{idx + 1}.</strong> {choice}
                  </button>
                );
              })}
            </div>
          )}

          {mode === "typed" && phase === "answering" && (
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              <input
                placeholder="Type the key number or term…"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && checkTyped()}
                style={{ flex: 1, padding: 12 }}
              />
              <button className="btn primary" onClick={checkTyped}>
                Check Answer
              </button>
            </div>
          )}

          {mode === "typed" && phase === "feedback" && (
            <p style={{ fontSize: 18, fontWeight: 700, color: typedCorrect ? "var(--good)" : "var(--bad)" }}>
              {typedCorrect ? "✓ Correct" : `✗ Not quite — expected: ${served.q.typedAnswer}`}
            </p>
          )}

          {mode === "cards" && phase === "answering" && (
            <button className="btn primary" onClick={() => setPhase("feedback")}>
              Reveal Answer (Space)
            </button>
          )}

          {phase === "feedback" && (
            <div style={{ marginTop: 16 }}>
              {mode !== "typed" && (
                <p style={{ fontSize: 18, color: "var(--good)", fontWeight: 700, marginBottom: 8 }}>
                  Answer: {served.q.choices[served.q.answerIndex]}
                </p>
              )}
              <p className="reading" style={{ color: "var(--text-2)", marginBottom: 16 }}>
                <RichText
                  text={served.q.explanation}
                  onRef={onRef}
                  fromLabel={`Study question — ${served.q.citation}`}
                />
              </p>
              <MemoryHook hook={served.q.memoryHook} />
              {findArticleEntry(served.q.article.split(".")[0]) && (
                <div className="refchips" style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    className="refchip"
                    onClick={() =>
                      onRef(
                        "article",
                        findArticleEntry(served.q.article.split(".")[0])!.article,
                        `Study question — ${served.q.citation}`
                      )
                    }
                  >
                    📖 Read the Art. {served.q.article.split(".")[0]} summary
                  </button>
                </div>
              )}
              {codeWordingForQuestion(served.q.article).map((entry) => (
                <CodeWordingCallout key={entry.id} entry={entry} />
              ))}
              {mode === "cards" ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ alignSelf: "center", color: "var(--muted)", fontSize: 14 }}>
                    Rate recall (keys 1–4):
                  </span>
                  <button className="btn" onClick={() => gradeAndNext(1, null)}>1. Again</button>
                  <button className="btn" onClick={() => gradeAndNext(2, null)}>2. Hard</button>
                  <button className="btn primary" onClick={() => gradeAndNext(3, null)}>3. Good</button>
                  <button className="btn" onClick={() => gradeAndNext(4, null)}>4. Easy</button>
                </div>
              ) : (
                <button
                  className="btn primary"
                  onClick={() =>
                    gradeAndNext(
                      pendingRating.current,
                      mode === "quiz" ? selected === served.correctIdx : typedCorrect ?? false
                    )
                  }
                >
                  Next question →
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/* ---------------- Mock Exam ---------------- */

interface ExamItem {
  q: NecQuestion;
  choices: string[];
  correctIdx: number;
}

function ExamTab({
  onRef,
  onFinish,
}: {
  onRef: GoRef;
  onFinish: (
    summary: { at: number; total: number; correct: number; percent: number; passed: boolean },
    results: { qid: string; correct: boolean }[]
  ) => void;
}) {
  const [count, setCount] = useState(100);
  const [items, setItems] = useState<ExamItem[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [flags, setFlags] = useState<Record<number, boolean>>({});
  const [idx, setIdx] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [nowTs, setNowTs] = useState(Date.now());
  const [grade, setGrade] = useState<ExamGrade | null>(null);
  const [missed, setMissed] = useState<number[]>([]);

  const running = items !== null && grade === null;
  const remaining = Math.max(0, Math.floor((endsAt - nowTs) / 1000));

  function start() {
    const bank = buildMockExam(questions, count, PSI_CATEGORY_WEIGHTS);
    setItems(bank.map((q) => serve(q)));
    setAnswers({});
    setFlags({});
    setIdx(0);
    setGrade(null);
    setMissed([]);
    setEndsAt(Date.now() + count * 2.4 * 60 * 1000); // 4 hours per 100 questions
    setNowTs(Date.now());
  }

  function submit() {
    if (!items) return;
    const entries = items.map((item, i) => ({
      question: item.q,
      correct: answers[i] === item.correctIdx,
    }));
    const g = gradeExam(entries);
    setGrade(g);
    setMissed(items.map((_, i) => i).filter((i) => answers[i] !== items[i].correctIdx));
    onFinish(
      { at: Date.now(), total: g.total, correct: g.correct, percent: g.percent, passed: g.passed },
      entries.map((e) => ({ qid: e.question.id, correct: e.correct }))
    );
  }

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (running && endsAt && nowTs >= endsAt) submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowTs, running]);

  if (!items) {
    return (
      <section className="card">
        <h2 style={{ marginBottom: 8 }}>Timed Mock Exam</h2>
        <p className="reading" style={{ color: "var(--text-2)", marginBottom: 12 }}>
          Built like the real PSI exam: questions mixed across all ten content categories in exam
          proportions, 70% to pass, 2.4 minutes per question (100 questions = 4 hours). The real
          exam also includes 10 unscored pretest items inside the same 4 hours.
        </p>
        {questions.length < 100 && (
          <p style={{ color: "var(--accent-text)", marginBottom: 12 }}>
            ⚠ The bank currently has {questions.length} questions, so longer exams repeat
            questions to reach full length. As the bank grows past 100, repeats disappear.
          </p>
        )}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <label>
            Length:{" "}
            <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
              <option value={25}>25 questions (1 hr)</option>
              <option value={50}>50 questions (2 hrs)</option>
              <option value={100}>100 questions (4 hrs)</option>
            </select>
          </label>
          <button className="btn primary" onClick={start}>
            Start exam
          </button>
        </div>
      </section>
    );
  }

  if (grade) {
    return (
      <div>
        <section className="card">
          <h2 style={{ marginBottom: 8 }}>
            {grade.passed ? "✅ PASS" : "❌ Not yet"} — {grade.percent}% ({grade.correct}/
            {grade.total})
          </h2>
          <p style={{ color: "var(--text-2)" }}>
            The Ohio exam requires 70%. {grade.passed ? "Nice work." : "Review the misses below — they are your study list."}
          </p>
          <h3 style={{ margin: "16px 0 8px" }}>Score by category (weakest first)</h3>
          <table className="rtable">
            <thead>
              <tr>
                <th>Category</th>
                <th>Correct</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {grade.byCategory.map((c) => (
                <tr key={c.category}>
                  <td>{c.category}</td>
                  <td>
                    {c.correct}/{c.total}
                  </td>
                  <td style={{ color: c.percent >= 70 ? "var(--good)" : "var(--bad)" }}>{c.percent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="btn primary" style={{ marginTop: 16 }} onClick={() => setItems(null)}>
            Back to exam setup
          </button>
        </section>
        {missed.length > 0 && (
          <section className="card">
            <h3 style={{ marginBottom: 12 }}>Missed questions ({missed.length})</h3>
            {missed.map((i) => (
              <div key={i} style={{ borderTop: "1px solid var(--border)", padding: "10px 0" }}>
                <p style={{ marginBottom: 4 }}>
                  <strong>Q{i + 1}.</strong> {items[i].q.prompt}
                </p>
                <p style={{ color: "var(--bad)", fontSize: 14 }}>
                  You picked:{" "}
                  {answers[i] !== undefined ? items[i].choices[answers[i]] : "(no answer)"}
                </p>
                <p style={{ color: "var(--good)", fontSize: 14 }}>
                  Correct: {items[i].q.choices[items[i].q.answerIndex]} — {items[i].q.citation}
                </p>
                <p className="reading" style={{ color: "var(--text-2)", fontSize: 15 }}>
                  <RichText
                    text={items[i].q.explanation}
                    onRef={onRef}
                    fromLabel="Mock exam review"
                  />
                </p>
                <MemoryHook hook={items[i].q.memoryHook} />
                {codeWordingForQuestion(items[i].q.article, 1).map((entry) => (
                  <CodeWordingCallout key={entry.id} entry={entry} />
                ))}
              </div>
            ))}
          </section>
        )}
      </div>
    );
  }

  const item = items[idx];
  const hh = Math.floor(remaining / 3600);
  const mm = Math.floor((remaining % 3600) / 60);
  const ss = remaining % 60;

  return (
    <div>
      <div className="statbar" style={{ marginBottom: 16 }}>
        <span>
          ⏱ <strong style={{ color: remaining < 600 ? "var(--bad)" : undefined }}>
            {hh}:{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </strong>
        </span>
        <span>
          Question <strong>{idx + 1}</strong> of {items.length}
        </span>
        <span>
          Answered: <strong>{Object.keys(answers).length}</strong> · Flagged:{" "}
          <strong>{Object.values(flags).filter(Boolean).length}</strong>
        </span>
        <button className="btn primary" onClick={submit}>
          Submit exam
        </button>
      </div>

      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
          <span className="badge">{item.q.citation}</span>
          <span className="badge">{item.q.category}</span>
          <button className="btn" onClick={() => setFlags((f) => ({ ...f, [idx]: !f[idx] }))}>
            {flags[idx] ? "🚩 Flagged" : "⚑ Flag for review"}
          </button>
        </div>
        <h2 style={{ marginBottom: 16 }}>{item.q.prompt}</h2>
        <div style={{ display: "grid", gap: 12 }}>
          {item.choices.map((choice, ci) => (
            <button
              key={ci}
              className={`choice ${answers[idx] === ci ? "selected" : ""}`}
              onClick={() => setAnswers((a) => ({ ...a, [idx]: ci }))}
            >
              <strong>{String.fromCharCode(65 + ci)}.</strong> {choice}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
          <button className="btn" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>
            ← Previous
          </button>
          <button className="btn" disabled={idx === items.length - 1} onClick={() => setIdx(idx + 1)}>
            Next →
          </button>
        </div>
      </section>

      <div className="palette">
        {items.map((_, i) => (
          <button
            key={i}
            className={`pbtn ${i === idx ? "current" : ""} ${answers[i] !== undefined ? "answered" : ""} ${flags[i] ? "flagged" : ""}`}
            onClick={() => setIdx(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Reference ---------------- */

/** Icon + label for a Top Matches row, by entry kind. */
const HIT_KIND_DISPLAY: Record<ReferenceHit["kind"], { icon: string; label: string }> = {
  table: { icon: "📊", label: "Table" },
  card: { icon: "⚡", label: "Quick-card" },
  walk: { icon: "🧮", label: "Walk-through" },
  rule: { icon: "📜", label: "Must-know rule" },
  article: { icon: "📖", label: "Article summary" },
};

/** "Used in: Module N" chips — the forward flip from a reference entry to
 *  the lesson(s) that use it. Jumping pushes the entry onto the Back stack,
 *  so the Back button returns here. */
function UsedIn({
  lessons: used,
  onLesson,
  fromLabel,
}: {
  lessons: LessonRef[];
  onLesson: GoLesson;
  fromLabel: string;
}) {
  if (used.length === 0) return null;
  return (
    <div className="refchips" style={{ marginTop: 10 }}>
      <span style={{ color: "var(--muted)", fontSize: 13 }}>Used in:</span>
      {used.slice(0, 4).map((l) => (
        <button
          key={l.id}
          type="button"
          className="refchip"
          onClick={() => onLesson(l.id, fromLabel)}
        >
          📘 Module {l.number}: {l.title}
        </button>
      ))}
    </div>
  );
}

function ReferenceTab({
  target,
  onRef,
  query,
  onQueryChange,
  onLesson,
}: {
  target: RefTarget | null;
  onRef: GoRef;
  /** Search text lives in the persisted nav state: flipping to a lesson and
   *  back (or refreshing) keeps the filter Pete had typed. */
  query: string;
  onQueryChange: (q: string) => void;
  onLesson: GoLesson;
}) {
  // A deep link always wins over an in-progress search: clear the filter so
  // the target entry is on the page, then scroll it into view.
  useEffect(() => {
    if (target) onQueryChange("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  useEffect(() => {
    if (!target) return;
    const el = document.getElementById(refDomId(target.kind, target.id));
    if (el) {
      const t = setTimeout(
        () => el.scrollIntoView({ behavior: "smooth", block: "start" }),
        80
      );
      return () => clearTimeout(t);
    }
  }, [target]);

  const isTarget = (kind: RefTarget["kind"], id: string) =>
    !!target && target.kind === kind && target.id === id;

  // Keyword search (Dec 2026): entries are scored against their
  // plain-language `keywords` aliases + title + citation + body by the shared
  // search module, filtered to matches, and sorted best-first inside each
  // section. With no query, everything shows in its natural order.
  const searching = query.trim().length > 0;
  const [openRuleId, setOpenRuleId] = useState<string | null>(null);
  const scored = <T,>(items: T[], score: (item: T) => number): T[] =>
    items
      .map((item) => ({ item, s: searching ? score(item) : 1 }))
      .filter(({ s }) => s > 0)
      .sort((a, b) => b.s - a.s)
      .map(({ item }) => item);

  const cards = scored(reference.quickCards, (c) => scoreSearchFields(query, cardSearchFields(c)));
  const tables = scored(reference.tables, (t) => scoreSearchFields(query, tableSearchFields(t)));
  const walks = scored(reference.walkthroughs, (w) => scoreSearchFields(query, walkSearchFields(w)));
  const arts = scored(articles, (a) => {
    // An article also surfaces when one of its must-know rules is the hit —
    // the callout renders inside the article's card (all of them, while
    // searching), at a small discount to the rule itself.
    const ruleBest = Math.max(
      0,
      ...a.article
        .split(/\s*&\s*/)
        .flatMap((num) => codeWordingForArticle(num))
        .map((e) => scoreSearchFields(query, ruleSearchFields(e)))
    );
    return Math.max(
      scoreSearchFields(query, articleSearchFields(a)),
      Math.floor(ruleBest * 0.85)
    );
  });
  const topHits = searching ? searchReference(query, 5) : [];
  const tableById = new Map(reference.tables.map((t) => [t.id, t]));

  return (
    <div>
      <input
        placeholder="Search the reference — try “lighting load table”, “box fill”, “grounding electrode”, “250.122”…"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        style={{ width: "100%", marginBottom: 20, padding: 12, fontSize: 16 }}
      />

      {searching && topHits.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <h2 style={{ marginBottom: 12 }}>🎯 Top matches</h2>
          <div className="grid">
            {topHits.map((h) => {
              const display = HIT_KIND_DISPLAY[h.kind];
              const ruleEntry =
                h.kind === "rule" ? codeWording.find((e) => e.id === h.id) : undefined;
              const isOpenRule = !!ruleEntry && openRuleId === h.id;
              return (
                <section className="card" key={`${h.kind}-${h.id}`} style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (ruleEntry) {
                        setOpenRuleId(isOpenRule ? null : h.id);
                      } else if (h.kind !== "rule") {
                        onRef(h.kind, h.id, "Search");
                      }
                    }}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      textAlign: "left",
                      color: "inherit",
                      font: "inherit",
                    }}
                  >
                    <span>
                      {display.icon} <strong>{h.title}</strong>
                      <span style={{ color: "var(--muted)", fontSize: 13 }}> · {display.label}</span>
                    </span>
                    <span className="badge">{h.citation}</span>
                  </button>
                  {isOpenRule && ruleEntry && (
                    <CodeWordingCallout entry={ruleEntry} />
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      <h2 style={{ marginBottom: 12 }}>⚡ Field Quick-Cards ({cards.length})</h2>
      <div className="grid" style={{ marginBottom: 28 }}>
        {cards.map((c) => (
          <section
            className={`card ${isTarget("card", c.id) ? "targeted" : ""}`}
            key={c.id}
            id={refDomId("card", c.id)}
            style={{ marginBottom: 0 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
              <h3>{c.title}</h3>
              <span className="badge">{c.citation}</span>
            </div>
            <p className="reading" style={{ color: "var(--text-2)", fontSize: 15 }}>
              <RichText
                text={c.body}
                onRef={onRef}
                fromLabel={c.title}
                fromRef={{ kind: "card", id: c.id }}
              />
            </p>
            <UsedIn
              lessons={lessonsForCitation(c.citation)}
              onLesson={onLesson}
              fromLabel={c.title}
            />
          </section>
        ))}
      </div>

      <h2 style={{ marginBottom: 12 }}>📊 Working Tables ({tables.length})</h2>
      {tables.map((t) => (
        <details
          className={`card ${isTarget("table", t.id) ? "targeted" : ""}`}
          key={t.id + (isTarget("table", t.id) ? `:${target!.nonce}` : "")}
          id={refDomId("table", t.id)}
          open={isTarget("table", t.id) || !!query}
        >
          <summary>
            <strong>{t.title}</strong> <span className="badge">{t.citation}</span>
          </summary>
          {t.note && (
            <p style={{ color: "var(--muted)", fontSize: 13, margin: "8px 0" }}>
              <RichText
                text={t.note}
                onRef={onRef}
                fromLabel={t.citation}
                fromRef={{ kind: "table", id: t.id }}
              />
            </p>
          )}
          <div style={{ overflowX: "auto" }}>
            <table className="rtable">
              <thead>
                <tr>
                  {t.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <UsedIn
            lessons={lessonsForTable(t.id)}
            onLesson={onLesson}
            fromLabel={t.citation}
          />
        </details>
      ))}

      <h2 style={{ margin: "28px 0 12px" }}>🧮 Calculation Walk-Throughs ({walks.length})</h2>
      {walks.map((w) => (
        <details
          className={`card ${isTarget("walk", w.id) ? "targeted" : ""}`}
          key={w.id + (isTarget("walk", w.id) ? `:${target!.nonce}` : "")}
          id={refDomId("walk", w.id)}
          open={isTarget("walk", w.id) || !!query}
        >
          <summary>
            <strong>{w.title}</strong> <span className="badge">{w.citation}</span>
          </summary>
          <p className="reading" style={{ color: "var(--text-2)", margin: "10px 0" }}>
            <RichText
              text={w.intro}
              onRef={onRef}
              fromLabel={w.title}
              fromRef={{ kind: "walk", id: w.id }}
            />
          </p>
          <ol style={{ paddingLeft: 22, color: "var(--text)" }}>
            {w.steps.map((s, i) => (
              <li key={i} style={{ marginBottom: 6 }}>
                <RichText
                  text={s}
                  onRef={onRef}
                  fromLabel={w.title}
                  fromRef={{ kind: "walk", id: w.id }}
                />
              </li>
            ))}
          </ol>
          <p style={{ color: "var(--good)", fontWeight: 600, marginTop: 10 }}>
            <RichText
              text={w.result}
              onRef={onRef}
              fromLabel={w.title}
              fromRef={{ kind: "walk", id: w.id }}
            />
          </p>
          <UsedIn
            lessons={lessonsForCitation(w.citation)}
            onLesson={onLesson}
            fromLabel={w.title}
          />
        </details>
      ))}

      <h2 style={{ margin: "28px 0 12px" }}>📖 Article Summaries ({arts.length})</h2>
      <div className="grid">
        {arts.map((art) => {
          const artTables = findTableIds(
            [art.summary, ...art.keyNumbers.map((k) => `${k.label} ${k.value}`)].join(" ")
          )
            .map((id) => tableById.get(id)!)
            .filter(Boolean);
          const allCallouts = art.article
            .split(/\s*&\s*/)
            .flatMap((num) => codeWordingForArticle(num));
          // While searching, show every callout — the one Pete searched for
          // may not be among the usual first three.
          const artCallouts = searching ? allCallouts : allCallouts.slice(0, 3);
          const artLabel = `Art. ${art.article} summary`;
          const artRef = { kind: "article", id: art.article } as const;
          return (
            <section
              className={`card ${isTarget("article", art.article) ? "targeted" : ""}`}
              key={art.article}
              id={refDomId("article", art.article)}
              style={{ marginBottom: 0 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, gap: 8 }}>
                <h3>Article {art.article}</h3>
                <span className="badge">{art.examWeight}</span>
              </div>
              <p style={{ color: "var(--accent-text)", fontSize: 14, marginBottom: 6 }}>{art.title}</p>
              <p className="reading" style={{ color: "var(--text-2)", fontSize: 15, marginBottom: 10 }}>
                <RichText text={art.summary} onRef={onRef} fromLabel={artLabel} fromRef={artRef} />
              </p>
              {art.keyNumbers.map((kn, idx) => (
                <div key={idx} style={{ borderTop: "1px solid var(--border)", padding: "6px 0", fontSize: 13 }}>
                  <strong>{kn.label}:</strong>{" "}
                  <span style={{ color: "var(--accent-text)" }}>
                    <RichText text={kn.value} onRef={onRef} fromLabel={artLabel} fromRef={artRef} />
                  </span>
                </div>
              ))}
              {artTables.length > 0 && (
                <div className="refchips" style={{ marginTop: 10 }}>
                  {artTables.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="refchip"
                      onClick={() => onRef("table", t.id, artLabel, artRef)}
                    >
                      📊 {t.citation}
                    </button>
                  ))}
                </div>
              )}
              <UsedIn
                lessons={lessonsForArticle(art.article)}
                onLesson={onLesson}
                fromLabel={artLabel}
              />
              {artCallouts.map((entry) => (
                <CodeWordingCallout key={entry.id} entry={entry} />
              ))}
            </section>
          );
        })}
      </div>
      {cards.length + tables.length + walks.length + arts.length === 0 && topHits.length === 0 && (
        <p style={{ color: "var(--muted)" }}>Nothing in the reference matches “{query}”.</p>
      )}
    </div>
  );
}

/* ---------------- Calculators ---------------- */

const CM_BY_AWG: Record<string, number> = {
  "14": 4110, "12": 6530, "10": 10380, "8": 16510, "6": 26240, "4": 41740,
  "3": 52620, "2": 66360, "1/0": 105600, "2/0": 133100, "3/0": 167800, "4/0": 211600,
};

function CalcsTab() {
  const [contAmps, setContAmps] = useState(48);
  const [nonContAmps, setNonContAmps] = useState(0);
  const [boxAwg, setBoxAwg] = useState<14 | 12 | 10 | 8 | 6>(12);
  const [boxConductors, setBoxConductors] = useState(4);
  const [boxYokes, setBoxYokes] = useState(1);
  const [boxClamps, setBoxClamps] = useState(false);
  const [vdPhase, setVdPhase] = useState<1 | 3>(1);
  const [vdMaterial, setVdMaterial] = useState<"copper" | "aluminum">("copper");
  const [vdAmps, setVdAmps] = useState(16);
  const [vdFeet, setVdFeet] = useState(150);
  const [vdAwg, setVdAwg] = useState("6");
  const [vdVolts, setVdVolts] = useState(120);
  const [motorFlc, setMotorFlc] = useState(28);
  const [motorFla, setMotorFla] = useState(26);
  const [motorSf, setMotorSf] = useState(1.15);

  const boxVol = calcBoxFillCuIn({
    awg: boxAwg,
    conductors: boxConductors,
    deviceYokes: boxYokes,
    hasInternalClamps: boxClamps,
    hasEquipmentGrounds: true,
  });
  const box = smallestStandardBox(boxVol);
  const vd = calcVoltageDrop({
    phase: vdPhase,
    material: vdMaterial,
    currentAmps: vdAmps,
    lengthFeet: vdFeet,
    circularMils: CM_BY_AWG[vdAwg],
    systemVoltage: vdVolts,
  });
  const motor = calcMotorSizing(motorFlc, motorFla, motorSf);

  return (
    <div className="grid">
      <section className="card" style={{ marginBottom: 0 }}>
        <h3>Continuous Load Sizing (125% / 100%)</h3>
        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <label>Continuous Amps: <input type="number" value={contAmps} onChange={(e) => setContAmps(Number(e.target.value))} /></label>
          <label>Non-Continuous Amps: <input type="number" value={nonContAmps} onChange={(e) => setNonContAmps(Number(e.target.value))} /></label>
          <p style={{ fontSize: 18, color: "var(--good)", fontWeight: 700 }}>
            Minimum Circuit Rating: {calcContinuousCircuitAmps(contAmps, nonContAmps)} A
          </p>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 0 }}>
        <h3>Box Fill (314.16) — with a real box answer</h3>
        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <label>
            Conductor AWG:{" "}
            <select value={boxAwg} onChange={(e) => setBoxAwg(Number(e.target.value) as 14 | 12 | 10 | 8 | 6)}>
              <option value={14}>14 AWG (2.00 cu in.)</option>
              <option value={12}>12 AWG (2.25 cu in.)</option>
              <option value={10}>10 AWG (2.50 cu in.)</option>
              <option value={8}>8 AWG (3.00 cu in.)</option>
              <option value={6}>6 AWG (5.00 cu in.)</option>
            </select>
          </label>
          <label>Conductors: <input type="number" value={boxConductors} onChange={(e) => setBoxConductors(Number(e.target.value))} /></label>
          <label>Device Yokes (×2 each): <input type="number" value={boxYokes} onChange={(e) => setBoxYokes(Number(e.target.value))} /></label>
          <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={boxClamps} onChange={(e) => setBoxClamps(e.target.checked)} />
            Internal cable clamps present (counts as 1)
          </label>
          <p style={{ fontSize: 18, color: "var(--good)", fontWeight: 700 }}>
            Required Volume: {boxVol} cu in.
          </p>
          <p style={{ color: "var(--text-2)" }}>
            {box
              ? `Smallest standard box that fits: ${box.label} (${box.cuIn} cu in.)`
              : "Larger than the common boxes listed — use a bigger enclosure or split the box."}
          </p>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 0 }}>
        <h3>Voltage Drop</h3>
        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <label>
            System:{" "}
            <select value={vdPhase} onChange={(e) => setVdPhase(Number(e.target.value) as 1 | 3)}>
              <option value={1}>Single-phase</option>
              <option value={3}>Three-phase</option>
            </select>{" "}
            <select value={vdMaterial} onChange={(e) => setVdMaterial(e.target.value as "copper" | "aluminum")}>
              <option value="copper">Copper (K=12.9)</option>
              <option value="aluminum">Aluminum (K=21.2)</option>
            </select>
          </label>
          <label>Load (A): <input type="number" value={vdAmps} onChange={(e) => setVdAmps(Number(e.target.value))} /></label>
          <label>One-way length (ft): <input type="number" value={vdFeet} onChange={(e) => setVdFeet(Number(e.target.value))} /></label>
          <label>
            Conductor:{" "}
            <select value={vdAwg} onChange={(e) => setVdAwg(e.target.value)}>
              {Object.keys(CM_BY_AWG).map((a) => (
                <option key={a} value={a}>{a} AWG</option>
              ))}
            </select>
          </label>
          <label>System voltage: <input type="number" value={vdVolts} onChange={(e) => setVdVolts(Number(e.target.value))} /></label>
          <p style={{ fontSize: 18, fontWeight: 700, color: vd.passesBranch3Percent ? "var(--good)" : "var(--bad)" }}>
            Drop: {vd.voltsDropped} V ({vd.percentDrop}%) — {vd.passesBranch3Percent ? "within the 3% branch-circuit target" : "over the 3% branch-circuit target"}
          </p>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 0 }}>
        <h3>Motor Sizing (Article 430)</h3>
        <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <label>Table FLC (A): <input type="number" value={motorFlc} onChange={(e) => setMotorFlc(Number(e.target.value))} /></label>
          <label>Nameplate FLA (A): <input type="number" value={motorFla} onChange={(e) => setMotorFla(Number(e.target.value))} /></label>
          <label>Service Factor: <input type="number" step="0.01" value={motorSf} onChange={(e) => setMotorSf(Number(e.target.value))} /></label>
          <p style={{ color: "var(--text-2)" }}>
            Conductors ≥ <strong style={{ color: "var(--good)" }}>{motor.minConductorAmps} A</strong> (125% of FLC)
            <br />
            Overloads ≤ <strong style={{ color: "var(--good)" }}>{motor.maxOverloadAmps} A</strong> ({motorSf >= 1.15 ? "125%" : "115%"} of nameplate FLA)
            <br />
            Max inverse-time breaker: <strong style={{ color: "var(--good)" }}>{motor.maxInverseTimeBreakerAmps} A</strong> (250% of FLC)
            <br />
            Max dual-element fuse: <strong style={{ color: "var(--good)" }}>{motor.maxDualElementFuseAmps} A</strong> (175% of FLC)
          </p>
        </div>
      </section>
    </div>
  );
}

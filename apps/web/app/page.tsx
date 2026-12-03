"use client";

import { useEffect, useState } from "react";
import { lessons, questions, articles } from "@nec/content";
import {
  scheduleCard,
  createInitialCardState,
  calcContinuousCircuitAmps,
  calcBoxFillCuIn,
  type CardScheduleState,
  type SM2Rating,
} from "@nec/assessment";

export default function HomePage() {
  const [tab, setTab] = useState<"lessons" | "sm2" | "calcs" | "tables">("lessons");
  const [examDate, setExamDate] = useState<string>("2027-02-15");

  // SM-2 Active Recall State
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [typedMode, setTypedMode] = useState(false);
  const [typedInput, setTypedInput] = useState("");
  const [schedules, setSchedules] = useState<Record<string, CardScheduleState>>({});

  // Calculator State
  const [contAmps, setContAmps] = useState(48);
  const [nonContAmps, setNonContAmps] = useState(0);
  const [boxAwg, setBoxAwg] = useState<14 | 12 | 10 | 8 | 6>(12);
  const [boxConductors, setBoxConductors] = useState(4);
  const [boxYokes, setBoxYokes] = useState(1);

  const currentQ = questions[cardIndex % questions.length];
  const currentSchedule = schedules[currentQ.id] ?? createInitialCardState(currentQ.id);

  function rateCurrent(rating: SM2Rating) {
    const next = scheduleCard(currentSchedule, rating, examDate);
    setSchedules((prev) => ({ ...prev, [currentQ.id]: next }));
    setRevealed(false);
    setTypedInput("");
    setCardIndex((i) => (i + 1) % questions.length);
  }

  useEffect(() => {
    if (tab !== "sm2") return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        rateCurrent(Number(e.key) as SM2Rating);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab, revealed, cardIndex, examDate, schedules]);

  return (
    <main className="container">
      <header className="header">
        <div>
          <h1>⚡ NEC 2023 MasterPrep</h1>
          <p style={{ color: "#94a3b8" }}>Ohio OCILB &amp; Journeyman Study Platform (SM-2 + Deadline Compression)</p>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 14, color: "#cbd5e1" }}>Target Exam Date:</span>
          <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        </label>
      </header>

      <nav className="tabs">
        <button className={`btn ${tab === "lessons" ? "active" : ""}`} onClick={() => setTab("lessons")}>1. Lessons ({lessons.length})</button>
        <button className={`btn ${tab === "sm2" ? "active" : ""}`} onClick={() => setTab("sm2")}>2. SM-2 Active Recall ({questions.length})</button>
        <button className={`btn ${tab === "tables" ? "active" : ""}`} onClick={() => setTab("tables")}>3. NEC Reference Tables</button>
        <button className={`btn ${tab === "calcs" ? "active" : ""}`} onClick={() => setTab("calcs")}>4. NEC Calculators</button>
      </nav>

      {tab === "lessons" && (
        <div>
          {lessons.map((lesson) => (
            <section className="card" key={lesson.id}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <h2>Module {lesson.number}: {lesson.title}</h2>
                <span className="badge">Art. {lesson.articles.join(", ")}</span>
              </div>
              <ul style={{ paddingLeft: 20, marginBottom: 10 }}>
                {lesson.essentials.map((pt, idx) => <li key={idx} style={{ marginBottom: 4 }}>{pt}</li>)}
              </ul>
              <p style={{ color: "#93c5fd" }}><strong>Worked Example:</strong> {lesson.workedExample}</p>
              <div className="trap"><strong>Exam Trap:</strong> {lesson.examTrap}</div>
            </section>
          ))}
        </div>
      )}

      {tab === "sm2" && (
        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <span className="badge">{currentQ.citation}</span>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14 }}>
              <input type="checkbox" checked={typedMode} onChange={(e) => setTypedMode(e.target.checked)} />
              Typed-Recall Mode
            </label>
          </div>
          <h2 style={{ marginBottom: 16 }}>{currentQ.prompt}</h2>

          {typedMode && !revealed && (
            <div style={{ marginBottom: 16, display: "flex", gap: 8 }}>
              <input
                placeholder="Type key number or term..."
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                style={{ flex: 1 }}
              />
              <button className="btn primary" onClick={() => setRevealed(true)}>Check Answer</button>
            </div>
          )}

          {!revealed ? (
            <button className="btn primary" onClick={() => setRevealed(true)}>Reveal Answer (Space)</button>
          ) : (
            <div>
              <p style={{ fontSize: 18, color: "#4ade80", fontWeight: 700, marginBottom: 8 }}>
                Answer: {currentQ.choices[currentQ.answerIndex]}
              </p>
              <p style={{ color: "#cbd5e1", marginBottom: 16 }}>{currentQ.explanation}</p>
              <p style={{ fontSize: 13, color: "#94a3b8", marginBottom: 10 }}>
                Current Interval: {currentSchedule.interval}d | Ease: {currentSchedule.efactor} — Rate recall (Hotkeys 1–4):
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn" onClick={() => rateCurrent(1)}>1. Again</button>
                <button className="btn" onClick={() => rateCurrent(2)}>2. Hard</button>
                <button className="btn primary" onClick={() => rateCurrent(3)}>3. Good</button>
                <button className="btn" onClick={() => rateCurrent(4)}>4. Easy</button>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === "tables" && (
        <div className="grid">
          {articles.map((art) => (
            <section className="card" key={art.article}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <h3>Article {art.article}</h3>
                <span className="badge">{art.examWeight}</span>
              </div>
              <p style={{ color: "#cbd5e1", fontSize: 14, marginBottom: 12 }}>{art.title}</p>
              {art.keyNumbers.map((kn, idx) => (
                <div key={idx} style={{ borderTop: "1px solid #334155", padding: "6px 0", fontSize: 13 }}>
                  <strong>{kn.label}:</strong> <span style={{ color: "#fbbf24" }}>{kn.value}</span>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      {tab === "calcs" && (
        <div className="grid">
          <section className="card">
            <h3>Continuous Load Sizing (125% / 100%)</h3>
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              <label>Continuous Amps: <input type="number" value={contAmps} onChange={(e) => setContAmps(Number(e.target.value))} /></label>
              <label>Non-Continuous Amps: <input type="number" value={nonContAmps} onChange={(e) => setNonContAmps(Number(e.target.value))} /></label>
              <p style={{ fontSize: 18, color: "#4ade80", fontWeight: 700 }}>
                Minimum Circuit Rating: {calcContinuousCircuitAmps(contAmps, nonContAmps)} A
              </p>
            </div>
          </section>

          <section className="card">
            <h3>Box Fill Volume (Table 314.16(B))</h3>
            <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
              <label>
                Conductor AWG:
                <select value={boxAwg} onChange={(e) => setBoxAwg(Number(e.target.value) as 14 | 12 | 10 | 8 | 6)}>
                  <option value={14}>14 AWG (2.00 cu in.)</option>
                  <option value={12}>12 AWG (2.25 cu in.)</option>
                  <option value={10}>10 AWG (2.50 cu in.)</option>
                  <option value={8}>8 AWG (3.00 cu in.)</option>
                </select>
              </label>
              <label>Conductors: <input type="number" value={boxConductors} onChange={(e) => setBoxConductors(Number(e.target.value))} /></label>
              <label>Device Yokes (x2): <input type="number" value={boxYokes} onChange={(e) => setBoxYokes(Number(e.target.value))} /></label>
              <p style={{ fontSize: 18, color: "#4ade80", fontWeight: 700 }}>
                Min Box Volume (incl. EGC): {calcBoxFillCuIn({ awg: boxAwg, conductors: boxConductors, deviceYokes: boxYokes, hasInternalClamps: false, hasEquipmentGrounds: true })} cu in.
              </p>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

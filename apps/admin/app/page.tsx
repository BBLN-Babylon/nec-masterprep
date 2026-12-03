import { articles, lessons, questions, glossary } from "@nec/content";

export default function AdminDashboard() {
  return (
    <main style={{ maxWidth: 1000, margin: "0 auto" }}>
      <h1>🛠️ NEC 2023 MasterPrep — Admin Portal</h1>
      <p style={{ color: "#94a3b8", marginBottom: 24 }}>
        Manage your 2023 NEC question bank, lessons, and commercial user database.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: 32 }}>
        {[
          { label: "Articles", count: articles.length },
          { label: "Lessons", count: lessons.length },
          { label: "Questions", count: questions.length },
          { label: "Glossary Terms", count: glossary.length },
        ].map((stat) => (
          <div key={stat.label} style={{ background: "#1e293b", padding: 16, borderRadius: 10, border: "1px solid #334155" }}>
            <div style={{ fontSize: 13, color: "#94a3b8" }}>{stat.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#fbbf24" }}>{stat.count}</div>
          </div>
        ))}
      </div>

      <h2>Question Bank Preview</h2>
      <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
        {questions.map((q) => (
          <div key={q.id} style={{ background: "#1e293b", padding: 14, borderRadius: 8, border: "1px solid #334155" }}>
            <div style={{ fontSize: 12, color: "#fbbf24", fontWeight: 700 }}>{q.id} • {q.citation}</div>
            <div style={{ margin: "6px 0" }}>{q.prompt}</div>
            <div style={{ fontSize: 13, color: "#4ade80" }}>Answer: {q.choices[q.answerIndex]}</div>
          </div>
        ))}
      </div>
    </main>
  );
}

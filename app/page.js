"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase } from "../lib/supabase";

const ANSWERS = ["Deployment", "Datenbank"];

export default function Home() {
  const [counts, setCounts] = useState({ Deployment: 0, Datenbank: 0 });
  const [loading, setLoading] = useState(true);
  const [voted, setVoted] = useState(null);
  const [error, setError] = useState("");

  // Stimmen pro Antwort in Supabase zählen
  async function loadCounts() {
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabase();
      const result = {};
      for (const answer of ANSWERS) {
        const { count, error } = await supabase
          .from("votes")
          .select("*", { count: "exact", head: true })
          .eq("answer", answer);
        if (error) throw error;
        result[answer] = count ?? 0;
      }
      setCounts(result);
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }

  // Eine Stimme als neue Zeile in Supabase speichern
  async function vote(answer) {
    setError("");
    try {
      const { error } = await getSupabase().from("votes").insert({ answer });
      if (error) throw error;
      setVoted(answer);
      await loadCounts();
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    loadCounts();
  }, []);

  const total = counts.Deployment + counts.Datenbank;

  return (
    <main className="card">
      <p className="kicker">Blitzumfrage · Modul 346</p>
      <h1>Was sollen wir vertiefen?</h1>

      <div className="buttons">
        {ANSWERS.map((a) => (
          <button key={a} onClick={() => vote(a)}>
            {a}
          </button>
        ))}
      </div>

      {voted && <p className="ok">Danke! Deine Stimme für «{voted}» ist gespeichert.</p>}
      {error && <p className="err">Fehler: {error}</p>}

      <h2>Ergebnis</h2>
      {ANSWERS.map((a) => {
        const pct = total ? Math.round((counts[a] / total) * 100) : 0;
        return (
          <div key={a} className="row">
            <div className="label">
              <span>{a}</span>
              <span>
                {counts[a]} {counts[a] === 1 ? "Stimme" : "Stimmen"}
              </span>
            </div>
            <div className="bar">
              <div className="fill" style={{ width: pct + "%" }} />
            </div>
          </div>
        );
      })}

      <button className="secondary" onClick={loadCounts} disabled={loading}>
        {loading ? "Lädt …" : "Ergebnis neu laden"}
      </button>

      <Link href="/ski" className="lazy">
        😴 Keine Lust mehr
      </Link>
    </main>
  );
}

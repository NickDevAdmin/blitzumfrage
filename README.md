# Blitzumfrage – Modul 346

Next.js-App auf **Vercel** und Supabase als Datenbank.
Frage: «Was sollen wir vertiefen?» – Antworten: «Deployment» oder «Datenbank».

## Datenfluss (für die Architekturkarte)

```
Browser (Handy/Laptop)
   │  1. lädt die Seite (HTML/JS)       ◄── Vercel (Next.js-App)
   │  2. insert { answer: "Datenbank" } ──► Supabase (Tabelle votes)
   │  3. select count pro Antwort       ──► Supabase
   │  4. Zahlen zurück                  ◄── Supabase
```

| Dienst   | Was der Anbieter betreibt               | Was wir konfigurieren                        |
|----------|-----------------------------------------|----------------------------------------------|
| Vercel   | Server, Build, HTTPS, CDN, Skalierung   | Repo verbinden, Umgebungsvariablen           |
| Supabase | Postgres-Datenbank, API, Backups        | Tabelle `votes`, Row Level Security-Regeln   |

Grenze des Gratis-Angebots: Ein Supabase-Free-Projekt wird nach ca. 1 Woche ohne Aktivität pausiert und hat 500 MB Datenbank-Speicher.

## Dateien

- `app/page.js` – die Umfrage (Buttons, Stimme speichern, Stimmen zählen)
- `lib/supabase.js` – Verbindung zu Supabase
- `supabase.sql` – Tabelle und Row Level Security (in Supabase ausführen)
- `.env.local.example` – Vorlage für die Schlüssel

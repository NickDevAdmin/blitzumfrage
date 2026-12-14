-- In Supabase: SQL Editor -> New query -> alles einfügen -> Run

-- 1) Tabelle für die Stimmen
create table if not exists public.votes (
  id bigint generated always as identity primary key,
  answer text not null check (answer in ('Deployment', 'Datenbank')),
  created_at timestamptz not null default now()
);

-- 2) Row Level Security einschalten (ohne Policy darf niemand etwas)
alter table public.votes enable row level security;

-- 2b) Der Rolle "anon" (öffentlicher Schlüssel) Lese- und Schreibrecht geben.
--     RLS unten schränkt das weiter ein.
grant select, insert on public.votes to anon;

-- 3) Jeder darf Stimmen lesen (zum Zählen)
create policy "Stimmen lesen"
  on public.votes for select
  to anon
  using (true);

-- 4) Jeder darf eine Stimme abgeben, aber nur mit einer gültigen Antwort.
--    Ändern oder Löschen ist NICHT erlaubt.
create policy "Stimme abgeben"
  on public.votes for insert
  to anon
  with check (answer in ('Deployment', 'Datenbank'));

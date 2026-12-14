import { createClient } from "@supabase/supabase-js";

// Öffentliche Werte (NEXT_PUBLIC_) – dürfen im Browser stehen.
// Geschützt werden die Daten durch Row Level Security in Supabase.
let client = null;

export function getSupabase() {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Umgebungsvariablen fehlen: NEXT_PUBLIC_SUPABASE_URL und NEXT_PUBLIC_SUPABASE_ANON_KEY"
    );
  }
  client = createClient(url, key);
  return client;
}

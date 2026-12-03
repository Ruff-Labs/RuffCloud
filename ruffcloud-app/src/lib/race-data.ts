// Reads race_results from Supabase's REST API (the same endpoint the board POSTs to).
// Server only: called from the dashboard page. Config comes from .env.local (see .env.example).
import type { RaceResultRow } from "@/lib/races"

const ROW_LIMIT = 200 // ~100 races
const TIMEOUT_MS = 4000

export type RaceLoad =
  | { ok: true; rows: RaceResultRow[] }
  | { ok: false; reason: "not-configured" | "unreachable" | "error"; message: string }

export async function loadRaceRows(): Promise<RaceLoad> {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "")
  const key = process.env.SUPABASE_ANON_KEY
  if (!url || !key) {
    return {
      ok: false,
      reason: "not-configured",
      message: "SUPABASE_URL / SUPABASE_ANON_KEY aren't set. Copy .env.example to .env.local and fill them in.",
    }
  }

  const query = `select=*&order=modified_at.desc.nullslast,id.desc&limit=${ROW_LIMIT}`
  let res: Response
  try {
    res = await fetch(`${url}/rest/v1/race_results?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return {
      ok: false,
      reason: "unreachable",
      message: `Can't reach the database at ${url}. Is \`supabase start\` running?`,
    }
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "")
    return { ok: false, reason: "error", message: `Database answered HTTP ${res.status}. ${body.slice(0, 300)}` }
  }
  return { ok: true, rows: (await res.json()) as RaceResultRow[] }
}

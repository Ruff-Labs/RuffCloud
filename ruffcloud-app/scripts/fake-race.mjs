// Sends one made-up race to Supabase exactly the way the board does
// (RuffFirmware firmware/src/database/SupabaseSync.cpp): same URL, headers and JSON fields.
// For testing the database + dashboard with no board. These rows ARE saved; demo mode isn't.
//
//   pnpm fake-race                  next race number for board "laptop"
//   pnpm fake-race --race 5         resend race 5 (already there = skipped, like the board)
//   pnpm fake-race --board ring-2   pretend to be another board
//
// Reads SUPABASE_URL / SUPABASE_ANON_KEY from .env.local (pnpm script passes --env-file).

const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}

const url = process.env.SUPABASE_URL?.replace(/\/+$/, "")
const key = process.env.SUPABASE_ANON_KEY
if (!url || !key) {
  console.error("SUPABASE_URL / SUPABASE_ANON_KEY missing: copy .env.example to .env.local and fill them in.")
  process.exit(1)
}
const board = opt("board") ?? "laptop"
const headers = { apikey: key, Authorization: `Bearer ${key}` }

async function nextRace() {
  const q = `select=race&board_id=eq.${encodeURIComponent(board)}&order=race.desc&limit=1`
  const res = await fetch(`${url}/rest/v1/race_results?${q}`, { headers })
  if (!res.ok) throw new Error(`reading last race: HTTP ${res.status} ${await res.text()}`)
  const rows = await res.json()
  return (rows[0]?.race ?? 0) + 1
}

const rand = (min, max) => min + Math.random() * (max - min)
const chance = (p) => Math.random() < p

// board local time with UTC offset, like the firmware sends: "2026-12-03 14:02:11-0600"
function wallTime(d) {
  const pad = (n) => String(n).padStart(2, "0")
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? "+" : "-"
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(Math.abs(off) / 60))}${pad(Math.abs(off) % 60)}`
  )
}

function lane(name, race, started, modified) {
  const start_ms = chance(0.1) ? -rand(5, 60) : rand(20, 280)
  const dnf = chance(0.1)
  const dogs = dnf ? Math.floor(rand(1, 4)) : 4
  const splits = [Math.abs(start_ms) + rand(3900, 4500)]
  for (let d = 1; d < dogs; d++) splits.push(rand(3800, 4700))
  const early = splits.map((_, i) => i > 0 && chance(0.08))
  const total = splits.reduce((a, b) => a + b, 0)
  return {
    board_id: board,
    heat: 1, // the firmware sends heat 1 for now
    race,
    lane: name,
    start_time: started,
    splits_ms: splits.map((s) => Number(s.toFixed(3))),
    race_time: dnf ? "DNF" : total.toFixed(3),
    modified_at: modified,
    operator: "Laptop test",
    start_ms: Number(start_ms.toFixed(3)),
    early_pass: early,
    winner: false,
    false_starts: chance(0.1) ? 1 : 0,
  }
}

const race = opt("race") ? Number(opt("race")) : await nextRace()
const now = new Date()
const rows = [
  lane("Left", race, wallTime(new Date(now - 25_000)), wallTime(now)),
  lane("Right", race, wallTime(new Date(now - 25_000)), wallTime(now)),
]
const t = (r) => (r.race_time === "DNF" ? Infinity : Number(r.race_time))
if (t(rows[0]) !== Infinity || t(rows[1]) !== Infinity) rows[t(rows[0]) <= t(rows[1]) ? 0 : 1].winner = true

const res = await fetch(`${url}/rest/v1/race_results?on_conflict=board_id,race,lane`, {
  method: "POST",
  headers: {
    ...headers,
    "Content-Type": "application/json",
    Prefer: "resolution=ignore-duplicates,return=minimal",
  },
  body: JSON.stringify(rows),
})
if (!res.ok) {
  console.error(`upload failed: HTTP ${res.status} ${await res.text()}`)
  process.exit(1)
}
const show = (r) => `${r.lane} ${r.race_time === "DNF" ? "DNF" : (Number(r.race_time) / 1000).toFixed(3) + "s"}${r.winner ? " (winner)" : ""}`
console.log(`sent race ${race} for board "${board}": ${rows.map(show).join(", ")}  (HTTP ${res.status})`)

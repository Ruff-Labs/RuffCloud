// Demo mode: made-up races in the browser only, for when the board can't connect.
// Same row shape as the real table, so they go through the same display code.
// Nothing here is ever written to the database.
import type { Lane, RaceResultRow } from "@/lib/races"

export const DEMO_BOARD = "demo"
export const DEMO_RACE_EVERY_MS = 10_000
const DOGS = 4

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const chance = (p: number) => Math.random() < p
const ms3 = (n: number) => Math.round(n * 1000) / 1000

function demoLane(lane: Lane, race: number, id: number, at: Date, startedAt: Date): RaceResultRow {
  const start_ms = chance(0.08) ? ms3(rand(-60, -5)) : ms3(rand(20, 280))
  const dnf = chance(0.08)
  const dogsRun = dnf ? Math.floor(rand(1, DOGS)) : DOGS
  const firstPass = ms3(Math.abs(start_ms) + rand(3900, 4500))
  const splits = [firstPass]
  for (let d = 1; d < dogsRun; d++) splits.push(ms3(rand(3800, 4700)))
  const early_pass = splits.map((_, i) => i > 0 && chance(0.06))
  const total = splits.reduce((a, b) => a + b, 0)

  return {
    id,
    board_id: DEMO_BOARD,
    heat: Math.ceil(race / 3),
    race,
    lane,
    start_time: startedAt.toISOString(),
    splits_ms: splits,
    race_time: dnf ? "DNF" : total.toFixed(3),
    modified_at: at.toISOString(),
    operator: "Demo",
    start_ms,
    early_pass,
    winner: false,
    false_starts: chance(0.08) ? 1 : 0,
  }
}

// the two lane rows of one race, finished at `at`
export function demoRace(race: number, at = new Date()): RaceResultRow[] {
  const startedAt = new Date(at.getTime() - 25_000)
  const left = demoLane("Left", race, race * 2 - 1, at, startedAt)
  const right = demoLane("Right", race, race * 2, at, startedAt)
  const t = (r: RaceResultRow) => (r.race_time && r.race_time !== "DNF" ? Number(r.race_time) : Infinity)
  if (t(left) !== Infinity || t(right) !== Infinity) {
    if (t(left) <= t(right)) left.winner = true
    else right.winner = true
  }
  return [left, right]
}

// a starting history so the screen isn't empty: `count` races, one every DEMO_RACE_EVERY_MS
export function demoHistory(count = 8, now = Date.now()): RaceResultRow[] {
  const rows: RaceResultRow[] = []
  for (let race = 1; race <= count; race++) {
    rows.push(...demoRace(race, new Date(now - (count - race) * DEMO_RACE_EVERY_MS)))
  }
  return rows
}

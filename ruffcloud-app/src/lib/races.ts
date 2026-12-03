// Race results as the board uploads them to Supabase (table: supabase/migrations/*_race_results.sql,
// writer: RuffFirmware firmware/src/database/SupabaseSync.cpp). One row per lane per race.
export type Lane = "Left" | "Right"

export type RaceResultRow = {
  id: number
  board_id: string
  heat: number
  race: number
  lane: Lane
  start_time: string | null
  splits_ms: number[] | null // [FirstPass, Dog1..Dog9], only the passes that happened
  race_time: string | null // ms with 3 decimals ("5493.000"), or "DNF"
  modified_at: string | null
  operator: string | null
  start_ms: number | null // reaction time vs green; negative = left early, null = no start seen
  early_pass: boolean[] | null // one per split: index 0 = FirstPass, index i = Dog i
  winner: boolean
  false_starts: number
}

export type LaneResult = Pick<
  RaceResultRow,
  "splits_ms" | "race_time" | "start_ms" | "early_pass" | "winner" | "false_starts"
>

export type Race = {
  key: string
  board_id: string
  heat: number
  race: number
  modified_at: string | null
  left: LaneResult | null
  right: LaneResult | null
}

// join the Left/Right rows of each race (per board) and sort newest first.
export function groupRaces(rows: RaceResultRow[]): Race[] {
  const byKey = new Map<string, Race>()
  for (const row of rows) {
    const key = `${row.board_id}:${row.race}`
    let race = byKey.get(key)
    if (!race) {
      race = {
        key,
        board_id: row.board_id,
        heat: row.heat,
        race: row.race,
        modified_at: row.modified_at,
        left: null,
        right: null,
      }
      byKey.set(key, race)
    }
    if (row.modified_at && (!race.modified_at || isoMs(row.modified_at) > isoMs(race.modified_at))) {
      race.modified_at = row.modified_at
    }
    const lane: LaneResult = {
      splits_ms: row.splits_ms,
      race_time: row.race_time,
      start_ms: row.start_ms,
      early_pass: row.early_pass,
      winner: row.winner,
      false_starts: row.false_starts,
    }
    if (row.lane === "Left") race.left = lane
    else race.right = lane
  }
  return [...byKey.values()].sort(
    (a, b) => isoMs(b.modified_at) - isoMs(a.modified_at) || b.race - a.race
  )
}

const isoMs = (iso: string | null) => (iso ? new Date(iso).getTime() || 0 : 0)

// pp to 3 decimals, without trailing zeros: 1200 → "1.2", 5493 → "5.493".
export function formatSeconds(ms: number) {
  return String(Number((ms / 1000).toFixed(3)))
}

const NUMBER = /^-?\d+(\.\d+)?$/

// total lane time in seconds or null for DNF / no time.
export function laneSeconds(lane: LaneResult | null) {
  const t = lane?.race_time
  return t != null && NUMBER.test(t) ? Number(t) / 1000 : null
}

export type LaneView = {
  total: { kind: "time"; value: string } | { kind: "code"; value: string } | { kind: "none" }
  start: { value: string; early: boolean } | null
  dogs: { dog: number; value: string; fault: boolean }[]
  faults: string[]
  winner: boolean
}

export function laneView(lane: LaneResult | null): LaneView {
  const raceTime = lane?.race_time ?? null
  const total: LaneView["total"] =
    raceTime == null || raceTime === ""
      ? { kind: "none" }
      : NUMBER.test(raceTime)
        ? { kind: "time", value: formatSeconds(Number(raceTime)) }
        : { kind: "code", value: raceTime }

  const startMs = lane?.start_ms ?? null
  const earlyStart = startMs != null && startMs < 0
  const early = lane?.early_pass ?? []
  const splits = lane?.splits_ms ?? []

  const dogs = splits.slice(1).map((ms, i) => {
    const dog = i + 1
    return { dog, value: formatSeconds(ms), fault: (dog === 1 && earlyStart) || !!early[dog] }
  })

  const faults: string[] = []
  const falseStarts = lane?.false_starts ?? 0
  if (falseStarts > 0) faults.push(falseStarts === 1 ? "False start" : `${falseStarts} false starts`)
  if (earlyStart) faults.push("D1 early start")
  if (early[0]) faults.push("First pass early")
  early.forEach((e, i) => {
    if (e && i > 0) faults.push(`D${i} early pass`)
  })

  return {
    total,
    start: startMs == null ? null : { value: formatSeconds(startMs), early: earlyStart },
    dogs,
    faults,
    winner: !!lane?.winner,
  }
}

export function timeAgo(iso: string | null, now = Date.now()) {
  if (!iso) return "—"
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return "just now"
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hr ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? "" : "s"} ago`
}

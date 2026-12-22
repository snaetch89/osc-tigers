// Domain types and every calculation the app shows. No I/O in here.

export type Position = 'QB' | 'C' | 'WR' | 'BL' | 'CB' | 'S'
export type Unit = 'offense' | 'defense' | 'all-purpose'
export type StatKey =
  | 'td_pass' | 'td_catch' | 'first_down' | 'two_pt'
  | 'flag_pull' | 'sack' | 'interception' | 'pass_breakup'

export const POSITIONS: Record<Position, { label: string; side: 'offense' | 'defense' }> = {
  QB: { label: 'Quarterback', side: 'offense' },
  C: { label: 'Center', side: 'offense' },
  WR: { label: 'Wide Receiver', side: 'offense' },
  BL: { label: 'Blitzer', side: 'defense' },
  CB: { label: 'Cornerback', side: 'defense' },
  S: { label: 'Safety', side: 'defense' },
}

export const UNITS: { id: Unit; label: string }[] = [
  { id: 'offense', label: 'Offense' },
  { id: 'defense', label: 'Defense' },
  { id: 'all-purpose', label: 'All-Purpose' },
]

export const STATS: Record<StatKey, { label: string; short: string; side: 'offense' | 'defense' }> = {
  td_pass: { label: 'TD Pass', short: 'TDP', side: 'offense' },
  td_catch: { label: 'TD Catch', short: 'TDC', side: 'offense' },
  first_down: { label: 'First Down', short: '1ST', side: 'offense' },
  two_pt: { label: '2-Pt Conversion', short: '2PT', side: 'offense' },
  flag_pull: { label: 'Flag Pull', short: 'FP', side: 'defense' },
  sack: { label: 'Sack', short: 'SCK', side: 'defense' },
  interception: { label: 'Interception', short: 'INT', side: 'defense' },
  pass_breakup: { label: 'Pass Breakup', short: 'PBU', side: 'defense' },
}
export const STAT_KEYS = Object.keys(STATS) as StatKey[]

/** Points a player gets per stat. Change the values here to change "Total Points". */
export const POINTS: Partial<Record<StatKey, number>> = { td_catch: 6, two_pt: 2 }

/**
 * Starting lineup, 5 on each side. `label` is what the coach calls the spot,
 * `pos` the roster position that fits it. x/y are the spot on the drawn field in percent.
 */
export const SLOTS = [
  { id: 'WR1', side: 'offense', pos: 'WR', label: 'X', name: 'Wide Receiver X', x: 14, y: 30 },
  { id: 'C', side: 'offense', pos: 'C', label: 'C', name: 'Center', x: 50, y: 30 },
  { id: 'WR2', side: 'offense', pos: 'WR', label: 'Z', name: 'Wide Receiver Z', x: 86, y: 30 },
  { id: 'WR3', side: 'offense', pos: 'WR', label: 'Y', name: 'Wide Receiver Y', x: 74, y: 70 },
  { id: 'QB', side: 'offense', pos: 'QB', label: 'QB', name: 'Quarterback', x: 50, y: 76 },
  { id: 'S1', side: 'defense', pos: 'S', label: 'SS', name: 'Strong Safety', x: 31, y: 24 },
  { id: 'S2', side: 'defense', pos: 'S', label: 'FS', name: 'Free Safety', x: 69, y: 24 },
  { id: 'CB1', side: 'defense', pos: 'CB', label: 'CB', name: 'Cornerback', x: 14, y: 66 },
  { id: 'BL', side: 'defense', pos: 'BL', label: 'B', name: 'Blitzer', x: 50, y: 74 },
  { id: 'CB2', side: 'defense', pos: 'CB', label: 'CB', name: 'Cornerback', x: 86, y: 66 },
] as const
export type SlotId = (typeof SLOTS)[number]['id']

export interface Player {
  id: string
  name: string
  jersey_number: number | null
  positions: Position[]
  joined_on: string | null
  active: boolean
}
export interface Season {
  id: string
  name: string
  started_on: string
  closed_at: string | null
  roster_snapshot: Player[] | null
}
export type StatLine = Record<StatKey, number>
export interface Game {
  id: string
  opponent: string
  kickoff: string | null
  our_score: number | null
  opp_score: number | null
  /** Finished by the coach. Only then it counts for the record. */
  is_final: boolean
  created_at: string
  player_stats: (StatLine & { player_id: string })[]
}
export interface TeamEvent {
  id: string
  type: 'practice' | 'gameday'
  title: string
  event_date: string
  start_time: string | null
  location: string | null
  maps_url: string | null
  attendance: { player_id: string }[]
  lineup_slots: { slot: SlotId; player_id: string }[]
  games: Game[]
}

export interface TeamLink { id: string; title: string; url: string }

export function unitOf(p: Pick<Player, 'positions'>): Unit {
  const sides = new Set(p.positions.map((x) => POSITIONS[x].side))
  return sides.size > 1 ? 'all-purpose' : sides.has('defense') ? 'defense' : 'offense'
}

export const emptyLine = (): StatLine =>
  Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as StatLine

export const pointsOf = (s: StatLine) =>
  STAT_KEYS.reduce((sum, k) => sum + s[k] * (POINTS[k] ?? 0), 0)

/** Attendance has been entered: at least one player is marked as present. */
export const isTaken = (e: TeamEvent) => e.attendance.length > 0
/** Only from its day on. Players can be marked earlier, to prepare a lineup. */
export const isCounted = (e: TeamEvent, now = today()) => isTaken(e) && e.event_date <= now

/** The next event, today's included. `events` are sorted by date. */
export const nextEvent = (events: TeamEvent[], now = today()) => events.find((e) => e.event_date >= now)
export const wasThere = (e: TeamEvent, playerId: string) =>
  e.attendance.some((a) => a.player_id === playerId)

export interface Rate { attended: number; total: number; pct: number | null }

/** Share of counted events of one type the player was at, from the day they joined. */
export function rateOf(p: Player, events: TeamEvent[], type: TeamEvent['type'], now = today()): Rate {
  const relevant = events.filter(
    (e) =>
      e.type === type && isCounted(e, now) &&
      (wasThere(e, p.id) || !p.joined_on || e.event_date >= p.joined_on),
  )
  const attended = relevant.filter((e) => wasThere(e, p.id)).length
  return {
    attended,
    total: relevant.length,
    pct: relevant.length ? Math.round((attended / relevant.length) * 100) : null,
  }
}

/**
 * Practice attendance of a whole group: every attended practice of every player,
 * divided by every practice that counted for them.
 */
export function groupRate(players: Player[], events: TeamEvent[], now = today()): Rate {
  let attended = 0
  let total = 0
  for (const p of players) {
    const r = rateOf(p, events, 'practice', now)
    attended += r.attended
    total += r.total
  }
  return { attended, total, pct: total ? Math.round((attended / total) * 100) : null }
}

/** Whether a player plays on that side. All-Purpose players count for both. */
export const playsOn = (p: Player, side: 'offense' | 'defense') =>
  p.positions.some((x) => POSITIONS[x].side === side)

export const ABSENT_DAYS = 28

/**
 * Weeks since the player was last at practice, if that is 4 or more, else null.
 * Only when practices took place in those last 4 weeks, so that a break
 * does not flag the whole team.
 */
export function weeksAbsent(p: Player, events: TeamEvent[], now = today()): number | null {
  const daysAgo = (d: string) => Math.round((Date.parse(now) - Date.parse(d)) / 864e5)
  const held = events.filter(
    (e) => e.type === 'practice' && isCounted(e, now) &&
      (wasThere(e, p.id) || !p.joined_on || e.event_date >= p.joined_on),
  )
  if (!held.some((e) => daysAgo(e.event_date) < ABSENT_DAYS)) return null
  const been = held.filter((e) => wasThere(e, p.id)).map((e) => e.event_date)
  // Never there: count from the first practice they missed.
  const since = been.length ? been.sort().at(-1)! : held.map((e) => e.event_date).sort()[0]
  const days = daysAgo(since)
  return days >= ABSENT_DAYS ? Math.floor(days / 7) : null
}

/** Sums the stats of all given games per player id. */
export function sumStats(games: Game[]): Map<string, StatLine> {
  const out = new Map<string, StatLine>()
  for (const g of games)
    for (const row of g.player_stats) {
      const line = out.get(row.player_id) ?? emptyLine()
      for (const k of STAT_KEYS) line[k] += row[k]
      out.set(row.player_id, line)
    }
  return out
}

/**
 * Rank in the team per category for one player. Equal values share a rank, and
 * a zero has none.
 */
export function ranksOf(stats: Map<string, StatLine>, playerId: string): Partial<Record<StatKey | 'points', number>> {
  const own = stats.get(playerId)
  const out: Partial<Record<StatKey | 'points', number>> = {}
  if (!own) return out
  const rank = (key: StatKey | 'points', value: (s: StatLine) => number) => {
    if (!value(own)) return
    out[key] = 1 + [...stats.values()].filter((s) => value(s) > value(own)).length
  }
  rank('points', pointsOf)
  for (const k of STAT_KEYS) rank(k, (s) => s[k])
  return out
}

export function ordinal(n: number) {
  const teen = n % 100 > 10 && n % 100 < 14
  return n + ((!teen && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th')
}

export function recordOf(games: Game[]) {
  const r = { w: 0, l: 0, t: 0, scored: 0, allowed: 0 }
  for (const g of games) {
    if (!g.is_final || g.our_score === null || g.opp_score === null) continue
    r.scored += g.our_score
    r.allowed += g.opp_score
    if (g.our_score > g.opp_score) r.w++
    else if (g.our_score < g.opp_score) r.l++
    else r.t++
  }
  return r
}

/** Result of a finished game, null while it is open. */
export const resultOf = (g: Game) =>
  !g.is_final ? null : g.our_score! > g.opp_score! ? 'W' : g.our_score! < g.opp_score! ? 'L' : 'T'

export const recordText = (r: { w: number; l: number; t: number }) =>
  r.t ? `${r.w}-${r.l}-${r.t}` : `${r.w}-${r.l}`

export const sortGames = (games: Game[]) =>
  [...games].sort(
    (a, b) =>
      (a.kickoff ?? '99').localeCompare(b.kickoff ?? '99') ||
      a.created_at.localeCompare(b.created_at),
  )

export const byNumber = (a: Player, b: Player) =>
  (a.jersey_number ?? 1e4) - (b.jersey_number ?? 1e4) || a.name.localeCompare(b.name)

export const PRACTICE_START = '22:00'
/** The first one is preselected. Locations used before are added to the list. */
export const PRACTICE_LOCATIONS = ['Limberg', 'BBS Brinkstraße']

/** Standard title: Practice-22.12.2026 */
export const practiceTitle = (date: string) => `Practice-${date.split('-').reverse().join('.')}`

/**
 * The link out of whatever was pasted. Sharing from the Maps app often copies
 * the name of the place along with it. Null if there is no https link.
 */
export const linkIn = (text: string) => text.match(/https:\/\/[^\s"<>]+/)?.[0] ?? null

/** A typed web address as a full URL, with https:// added if missing. Null if it is none. */
export function toUrl(text: string): string | null {
  const t = text.trim()
  if (!t || /\s/.test(t)) return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) && !/^[^/]*:\d/.test(t) ? t : `https://${t}`)
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : null
  } catch {
    return null
  }
}
export const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '')

/** Today in the visitor's time zone as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString('sv-SE')

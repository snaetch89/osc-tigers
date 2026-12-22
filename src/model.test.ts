import { expect, test } from 'vitest'
import { emptyLine, groupRate, playsOn, pointsOf, rateOf, recordOf, recordText, sumStats, unitOf, weeksAbsent } from './model'
import type { Game, Player, TeamEvent } from './model'

const player = (o: Partial<Player> = {}): Player => ({
  id: 'a', name: 'A', jersey_number: 1, positions: ['QB'], joined_on: null, active: true, ...o,
})
const event = (date: string, present: string[], type: TeamEvent['type'] = 'practice'): TeamEvent => ({
  id: date, type, title: 'x', event_date: date, start_time: null, location: null,
  attendance: present.map((player_id) => ({ player_id })), lineup_slots: [], games: [],
})
const game = (our: number | null, opp: number | null, stats: Partial<Game['player_stats'][0]>[] = []): Game => ({
  id: 'g', opponent: 'o', kickoff: null, our_score: our, opp_score: opp, is_final: our !== null, created_at: '',
  player_stats: stats.map((s) => ({ player_id: 'a', ...emptyLine(), ...s })),
})

test('positions on both sides make a player all-purpose', () => {
  expect(unitOf({ positions: ['QB', 'WR'] })).toBe('offense')
  expect(unitOf({ positions: ['S'] })).toBe('defense')
  expect(unitOf({ positions: ['WR', 'CB'] })).toBe('all-purpose')
})

test('attendance counts only events of that type with attendance taken', () => {
  const events = [
    event('2027-01-01', ['a']), event('2027-01-08', ['b']), event('2027-01-15', ['a', 'b']),
    event('2027-01-22', []), event('2027-01-23', ['b'], 'gameday'),
  ]
  expect(rateOf(player(), events, 'practice')).toEqual({ attended: 2, total: 3, pct: 67 })
  expect(rateOf(player(), events, 'gameday')).toEqual({ attended: 0, total: 1, pct: 0 })
  expect(rateOf(player(), [], 'practice').pct).toBeNull()
})

test('events before the join date only count if the player was there', () => {
  const events = [event('2027-01-01', ['b']), event('2027-01-02', ['a']), event('2027-02-01', ['a'])]
  expect(rateOf(player({ joined_on: '2027-02-01' }), events, 'practice')).toEqual({ attended: 2, total: 2, pct: 100 })
})

test('points go to the scorer: 6 per TD catch, 2 per two-point conversion', () => {
  expect(pointsOf({ ...emptyLine(), td_catch: 2, two_pt: 1, td_pass: 5, first_down: 3 })).toBe(14)
})

test('stats add up over games', () => {
  const sum = sumStats([game(1, 0, [{ sack: 1 }]), game(1, 0, [{ sack: 2, td_pass: 1 }])]).get('a')!
  expect([sum.sack, sum.td_pass]).toEqual([3, 1])
})

test('record ignores games that are not finished', () => {
  const r = recordOf([game(20, 12), game(6, 6), game(0, 8), game(null, null), { ...game(50, 0), is_final: false }])
  expect(recordText(r)).toBe('1-1-1')
  expect([r.scored, r.allowed]).toEqual([26, 26])
})

test('team attendance weighs every practice of every player, all-purpose counts on both sides', () => {
  const qb = player({ id: 'a', positions: ['QB'] })
  const both = player({ id: 'b', positions: ['WR', 'CB'] })
  const safety = player({ id: 'c', positions: ['S'], joined_on: '2027-01-08' })
  const events = [event('2027-01-01', ['a', 'b']), event('2027-01-08', ['a'])]
  const rate = (ps: Player[]) => groupRate(ps, events)
  const all = [qb, both, safety]
  expect(rate(all)).toEqual({ attended: 3, total: 5, pct: 60 })
  expect(rate(all.filter((p) => playsOn(p, 'offense'))).pct).toBe(75)
  expect(rate(all.filter((p) => playsOn(p, 'defense'))).pct).toBe(33)
})

test('players are flagged after four weeks without practice', () => {
  const events = [event('2027-01-01', ['a', 'b']), event('2027-01-15', ['b']), event('2027-01-25', ['b'])]
  expect(weeksAbsent(player(), events, '2027-01-28')).toBeNull()
  expect(weeksAbsent(player(), events, '2027-01-29')).toBe(4)
  expect(weeksAbsent(player({ id: 'b' }), events, '2027-01-29')).toBeNull()
  // never showed up
  expect(weeksAbsent(player({ id: 'c' }), events, '2027-02-05')).toBe(5)
  // joined recently
  expect(weeksAbsent(player({ id: 'c', joined_on: '2027-01-20' }), events, '2027-01-29')).toBeNull()
  // no practice in the last four weeks: a break, nobody is flagged
  expect(weeksAbsent(player(), events, '2027-03-30')).toBeNull()
})

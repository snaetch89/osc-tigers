import { expect, test } from 'vitest'
import { emptyLine, groupRate, linkIn, nextEvent, playsOn, pointsOf, practiceTitle, ordinal, ranksOf, rateOf, recordOf, toUrl, hostOf, recordText, sumStats, unitOf, weeksAbsent } from './model'
import type { Game, Player, TeamEvent } from './model'

const LATER = '2027-12-31'
const player = (o: Partial<Player> = {}): Player => ({
  id: 'a', name: 'A', jersey_number: 1, positions: ['QB'], joined_on: null, active: true, ...o,
})
const event = (date: string, present: string[], type: TeamEvent['type'] = 'practice'): TeamEvent => ({
  id: date, type, title: 'x', event_date: date, start_time: null, location: null, maps_url: null,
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
  expect(rateOf(player(), events, 'practice', LATER)).toEqual({ attended: 2, total: 3, pct: 67 })
  expect(rateOf(player(), events, 'gameday', LATER)).toEqual({ attended: 0, total: 1, pct: 0 })
  expect(rateOf(player(), [], 'practice', LATER).pct).toBeNull()
})

test('events before the join date only count if the player was there', () => {
  const events = [event('2027-01-01', ['b']), event('2027-01-02', ['a']), event('2027-02-01', ['a'])]
  expect(rateOf(player({ joined_on: '2027-02-01' }), events, 'practice', LATER)).toEqual({ attended: 2, total: 2, pct: 100 })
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
  const rate = (ps: Player[]) => groupRate(ps, events, LATER)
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

test('ranks share places on a tie and ignore zeros', () => {
  const line = (o: object) => ({ ...emptyLine(), ...o })
  const stats = new Map([
    ['a', line({ sack: 5, td_catch: 1 })], ['b', line({ sack: 5 })], ['c', line({ sack: 3 })], ['d', line({ sack: 1 })],
  ])
  expect(ranksOf(stats, 'a')).toEqual({ sack: 1, td_catch: 1, points: 1 })
  expect(ranksOf(stats, 'b')).toEqual({ sack: 1 })
  expect(ranksOf(stats, 'c')).toEqual({ sack: 3 })
  expect(ranksOf(stats, 'd')).toEqual({ sack: 4 })
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd'])
  expect(ranksOf(stats, 'nobody')).toEqual({})
})

test('practice title and pasted map links', () => {
  expect(practiceTitle('2027-01-05')).toBe('Practice-05.01.2027')
  expect(linkIn('Sportplatz Limberg https://maps.app.goo.gl/AbC123 ')).toBe('https://maps.app.goo.gl/AbC123')
  expect(linkIn('javascript:alert(1)')).toBeNull()
  expect(linkIn('Limberg')).toBeNull()
})

test('an upcoming event with attendance is still next, and does not count yet', () => {
  const events = [event('2027-01-01', ['a']), event('2027-01-10', ['b'])]
  expect(nextEvent(events, '2027-01-05')?.id).toBe('2027-01-10')
  expect(nextEvent(events, '2027-01-10')?.id).toBe('2027-01-10')
  expect(nextEvent(events, '2027-01-11')).toBeUndefined()
  expect(rateOf(player(), events, 'practice', '2027-01-05')).toEqual({ attended: 1, total: 1, pct: 100 })
  expect(rateOf(player(), events, 'practice', '2027-01-10').pct).toBe(50)
})

test('typed web addresses', () => {
  expect(toUrl('www.5erdffl.de/liga')).toBe('https://www.5erdffl.de/liga')
  expect(toUrl(' http://example.com ')).toBe('http://example.com/')
  expect(toUrl('example.com:8080/x')).toBe('https://example.com:8080/x')
  for (const bad of ['', 'liga', 'liga page', 'javascript:alert(1)', 'mailto:a@b.de', 'https://']) expect(toUrl(bad)).toBeNull()
  expect(hostOf('https://www.example.com/a')).toBe('example.com')
})

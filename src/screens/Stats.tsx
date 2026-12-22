import { useState } from 'react'
import { byNumber, emptyLine, groupRate, playsOn, pointsOf, rateOf, STAT_KEYS, STATS, sumStats, unitOf, weeksAbsent } from '../model'
import type { Player, StatKey, StatLine } from '../model'
import { useStore } from '../store'
import { AbsentTag, Empty, Meter, Num, pct, Segments } from '../ui'

type View = 'offense' | 'defense' | 'all-purpose' | 'attendance'
let lastView: View = 'offense'

export function Stats() {
  const { events, season, roster, playerById } = useStore()
  const [view, setViewState] = useState<View>(lastView)
  const setView = (v: View) => { lastView = v; setViewState(v) }
  const stats = sumStats(events.flatMap((e) => e.games))
  // Former players keep their numbers in this season.
  const everyone = [...new Set([...roster, ...[...stats.keys()].flatMap((id) => playerById.get(id) ?? [])])]
  const keys = STAT_KEYS.filter((k) => view === 'all-purpose' || STATS[k].side === view)
  const players = everyone.filter((p) => {
    if (view === 'attendance') return true
    const unit = unitOf(p)
    if (view === 'all-purpose') return unit === view
    return unit === view || unit === 'all-purpose' || keys.some((k) => stats.get(p.id)?.[k])
  })
  const gameDays = new Map(everyone.map((p) => [p.id, rateOf(p, events, 'gameday').attended]))

  return (
    <>
      <div className="pagehead"><div><h1>Season stats</h1><p className="muted">{season.name}</p></div></div>
      <Segments label="Stats group" value={view} onChange={setView} options={[
        { id: 'offense', label: 'Offense' }, { id: 'defense', label: 'Defense' },
        { id: 'all-purpose', label: 'All-Purpose' }, { id: 'attendance', label: 'Attendance' },
      ]} />
      {!players.length
        ? <Empty title="No players here yet"><p>Stats show up once players are on the roster.</p></Empty>
        : view === 'attendance'
          ? <AttendanceRanking players={players} />
          : (
            <section className="panel glass">
              <StatTable key={view} players={players} stats={stats} keys={keys} gameDays={gameDays} points={view !== 'defense'} />
            </section>
          )}
    </>
  )
}

function AttendanceRanking({ players }: { players: Player[] }) {
  const { events, archived } = useStore()
  const [sort, setSort] = useState<'high' | 'low'>('high')
  const rows = players
    .map((p) => ({ p, practice: rateOf(p, events, 'practice'), gameday: rateOf(p, events, 'gameday'), weeks: archived ? null : weeksAbsent(p, events) }))
    .sort((a, b) => {
      // Players without a counted practice go last either way.
      if (a.practice.pct === null || b.practice.pct === null) return Number(a.practice.pct === null) - Number(b.practice.pct === null) || byNumber(a.p, b.p)
      const d = b.practice.pct - a.practice.pct || b.practice.attended - a.practice.attended
      return (sort === 'high' ? d : -d) || byNumber(a.p, b.p)
    })
  const absent = rows.filter((r) => r.weeks !== null).length
  const groups = [
    { label: 'Whole team', unit: 'all', rate: groupRate(players, events) },
    { label: 'Offense', unit: 'offense', rate: groupRate(players.filter((p) => playsOn(p, 'offense')), events) },
    { label: 'Defense', unit: 'defense', rate: groupRate(players.filter((p) => playsOn(p, 'defense')), events) },
  ]
  return (
    <>
      <section className="panel glass rates">
        <h2>Practice attendance</h2>
        <dl>
          {groups.map((g) => (
            <div key={g.label} data-unit={g.unit}><dt>{g.label}</dt><dd>{pct(g.rate)}</dd><Meter value={g.rate.pct} /></div>
          ))}
        </dl>
        <p className="muted">All-Purpose players count for offense and defense.</p>
      </section>
      <section className="panel glass">
        <div className="panel-head">
          <h2>Players</h2>
          <button className="btn small" onClick={() => setSort(sort === 'high' ? 'low' : 'high')}>{sort === 'high' ? 'Highest first' : 'Lowest first'}</button>
        </div>
        {absent > 0 && <p className="absent-note">{absent === 1 ? '1 player has' : `${absent} players have`} not been to practice for 4 weeks or more.</p>}
        {rows.map(({ p, practice, gameday, weeks }) => (
          <a className="line" key={p.id} href={`#/roster/${p.id}`} data-absent={weeks !== null}>
            <Num player={p} />
            <span className="grow">
              <b>{p.name}</b>
              <Meter value={practice.pct} />
              <small>{practice.attended} of {practice.total} practices · {gameday.attended} of {gameday.total} game days</small>
              {weeks !== null && <AbsentTag weeks={weeks} />}
            </span>
            <span className="score">{pct(practice)}</span>
          </a>
        ))}
      </section>
    </>
  )
}

type Col = 'name' | 'gd' | 'pts' | StatKey

export function StatTable({ players, stats, keys, gameDays, points }: {
  players: Player[]; stats: Map<string, StatLine>; keys: StatKey[]; gameDays?: Map<string, number>; points?: boolean
}) {
  const cols: { id: Exclude<Col, 'name'>; short: string; label: string }[] = [
    ...(gameDays ? [{ id: 'gd' as const, short: 'GD', label: 'Game days' }] : []),
    ...(points ? [{ id: 'pts' as const, short: 'PTS', label: 'Total points' }] : []),
    ...keys.map((k) => ({ id: k, short: STATS[k].short, label: STATS[k].label })),
  ]
  const [sort, setSort] = useState<{ col: Col; desc: boolean }>({ col: points ? 'pts' : keys[0], desc: true })
  // First tap sorts from the top, a second tap turns the order around.
  const sortBy = (col: Col) => setSort((s) => ({ col, desc: s.col === col ? !s.desc : col !== 'name' }))
  const ariaSort = (col: Col) => (sort.col !== col ? undefined : sort.desc ? 'descending' : 'ascending')
  const value = (p: Player, c: Exclude<Col, 'name'>) => {
    if (c === 'gd') return gameDays!.get(p.id) ?? 0
    const line = stats.get(p.id) ?? emptyLine()
    return c === 'pts' ? pointsOf(line) : line[c]
  }
  const { col, desc } = sort
  const rows = [...players].sort((a, b) => {
    const d = col === 'name' ? a.name.localeCompare(b.name) : value(a, col) - value(b, col)
    return (desc ? -d : d) || byNumber(a, b)
  })
  return (
    <>
      <div className="tablewrap" tabIndex={0} role="region" aria-label="Player stats table">
        <table>
          <thead>
            <tr>
              <th scope="col" aria-sort={ariaSort('name')}><button onClick={() => sortBy('name')}>Player</button></th>
              {cols.map((c) => (
                <th scope="col" key={c.id} aria-sort={ariaSort(c.id)}>
                  <button title={c.label} aria-label={`Sort by ${c.label}`} onClick={() => sortBy(c.id)}>{c.short}</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <th scope="row"><a href={`#/roster/${p.id}`}><Num player={p} /><span>{p.name}</span></a></th>
                {cols.map((c) => {
                  const v = value(p, c.id)
                  return <td key={c.id} data-zero={v === 0} data-sorted={col === c.id}>{v}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="legend">{cols.map((c) => <span key={c.id}><b>{c.short}</b> {c.label}</span>)}</p>
    </>
  )
}

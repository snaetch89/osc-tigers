import { byNumber, isTaken, pointsOf, rateOf, recordOf, recordText, sortGames, STATS, sumStats, today } from '../model'
import type { Player, StatKey } from '../model'
import { useStore } from '../store'
import { DateBlock, Icon, Num, pct, time } from '../ui'

export const resultOf = (our: number | null, opp: number | null) =>
  our === null || opp === null ? null : our > opp ? 'W' : our < opp ? 'L' : 'T'

export function Home() {
  const { season, events, roster, canEdit, archived } = useStore()
  const games = events.flatMap((e) => e.games)
  const record = recordOf(games)
  const next = events.find((e) => e.event_date >= today() && !isTaken(e))
  const lastDay = events.filter((e) => e.type === 'gameday' && e.games.some((g) => g.our_score !== null)).at(-1)
  const stats = sumStats(games)
  const practices = events.filter((e) => e.type === 'practice' && isTaken(e)).length

  const best = (value: (p: Player) => number) => {
    const ranked = roster.map((p) => ({ p, v: value(p) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v || byNumber(a.p, b.p))
    return ranked[0]
  }
  const stat = (k: StatKey) => (p: Player) => stats.get(p.id)?.[k] ?? 0
  const leaders = [
    { label: 'Total Points', top: best((p) => { const s = stats.get(p.id); return s ? pointsOf(s) : 0 }) },
    ...(['td_pass', 'td_catch', 'flag_pull', 'interception', 'sack'] as const).map((k) => ({ label: `${STATS[k].label}${k === 'td_pass' ? 'es' : k === 'td_catch' ? 'es' : 's'}`, top: best(stat(k)) })),
  ].filter((l) => l.top)
  const regulars = roster
    .map((p) => ({ p, r: rateOf(p, events, 'practice') }))
    .filter((x) => x.r.attended)
    .sort((a, b) => b.r.pct! - a.r.pct! || b.r.attended - a.r.attended || byNumber(a.p, b.p))
    .slice(0, 5)

  return (
    <div className="home">
      <section className="hero">
        <img src="/logo.png" alt="" width={720} height={419} />
        <div>
          <h1>OSC Flag Tigers</h1>
          <div className="glass">
          <p>{season.name}</p>
          <dl className="figures">
            <div><dt>Record</dt><dd>{recordText(record)}</dd></div>
            <div><dt>Points scored</dt><dd>{record.scored}</dd></div>
            <div><dt>Points allowed</dt><dd>{record.allowed}</dd></div>
            <div><dt>Practices</dt><dd>{practices}</dd></div>
          </dl>
          </div>
        </div>
      </section>

      {!archived && <section className="panel glass">
        <h2>Next up</h2>
        {next ? (
          <a className="line" href={`#/events/${next.id}`}>
            <DateBlock date={next.event_date} />
            <span className="grow"><b>{next.title}</b><small>{[time(next.start_time), next.location].filter(Boolean).join(' · ') || (next.type === 'gameday' ? 'Game day' : 'Practice')}</small></span>
            <Icon name="next" />
          </a>
        ) : (
          <p className="muted">Nothing scheduled yet.{canEdit && <> <a href="#/events">Add an event</a></>}</p>
        )}
      </section>}

      {lastDay && (
        <section className="panel glass">
          <h2><a href={`#/events/${lastDay.id}`}>{lastDay.title}</a></h2>
          {sortGames(lastDay.games).map((g) => (
            <a className="line" key={g.id} href={`#/events/${lastDay.id}/games/${g.id}`}>
              <span className="result" data-r={resultOf(g.our_score, g.opp_score)}>{resultOf(g.our_score, g.opp_score) ?? '–'}</span>
              <span className="grow"><b>{g.opponent}</b></span>
              <span className="score">{g.our_score === null ? time(g.kickoff) || 'Not played' : `${g.our_score}:${g.opp_score}`}</span>
            </a>
          ))}
        </section>
      )}

      {leaders.length > 0 && (
        <section className="panel glass">
          <h2>Season leaders</h2>
          {leaders.map(({ label, top }) => (
            <a className="line" key={label} href={`#/roster/${top!.p.id}`}>
              <Num player={top!.p} />
              <span className="grow"><b>{top!.p.name}</b><small>{label}</small></span>
              <span className="score">{top!.v}</span>
            </a>
          ))}
        </section>
      )}

      {regulars.length > 0 && (
        <section className="panel glass">
          <h2>Best practice attendance</h2>
          {regulars.map(({ p, r }) => (
            <a className="line" key={p.id} href={`#/roster/${p.id}`}>
              <Num player={p} />
              <span className="grow"><b>{p.name}</b><small>{r.attended} of {r.total} practices</small></span>
              <span className="score">{pct(r)}</span>
            </a>
          ))}
        </section>
      )}
    </div>
  )
}

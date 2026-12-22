import { byNumber, isCounted, nextEvent, pointsOf, rateOf, recordOf, recordText, resultOf, sortGames, STAT_KEYS, STATS, sumStats } from '../model'
import type { Player, StatKey } from '../model'
import { useStore } from '../store'
import { Logo } from '../theme'
import { DateBlock, Icon, Num, pct, time, TypeTag } from '../ui'

export function Home() {
  const { season, events, roster, canEdit, archived } = useStore()
  const games = events.flatMap((e) => e.games)
  const record = recordOf(games)
  const next = nextEvent(events)
  const lastDay = events.filter((e) => e.type === 'gameday' && e.games.some((g) => g.our_score !== null)).at(-1)
  const stats = sumStats(games)
  const practices = events.filter((e) => e.type === 'practice' && isCounted(e)).length

  const best = (value: (p: Player) => number) => {
    const ranked = roster.map((p) => ({ p, v: value(p) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v || byNumber(a.p, b.p))
    return ranked[0]
  }
  const stat = (k: StatKey) => (p: Player) => stats.get(p.id)?.[k] ?? 0
  const leaders = [
    { label: 'Total Points', top: best((p) => { const s = stats.get(p.id); return s ? pointsOf(s) : 0 }) },
    ...STAT_KEYS.map((k) => ({ label: STATS[k].label + (/(s|ch)$/.test(STATS[k].label) ? 'es' : 's'), top: best(stat(k)) })),
  ]
  const regulars = roster
    .map((p) => ({ p, r: rateOf(p, events, 'practice') }))
    .filter((x) => x.r.attended)
    .sort((a, b) => b.r.pct! - a.r.pct! || b.r.attended - a.r.attended || byNumber(a.p, b.p))
    .slice(0, 5)

  return (
    <div className="home">
      <section className="hero">
        <Logo width={720} />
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
            <span className="grow"><b>{next.title}</b><small><TypeTag type={next.type} />{[time(next.start_time), next.location].filter(Boolean).join(' · ')}</small></span>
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
              <span className="result" data-r={resultOf(g)}>{resultOf(g) ?? '–'}</span>
              <span className="grow"><b>{g.opponent}</b></span>
              <span className="score">{g.our_score === null ? time(g.kickoff) || 'Not played' : `${g.our_score}:${g.opp_score}`}</span>
            </a>
          ))}
        </section>
      )}

      {leaders.some((l) => l.top) && (
        <section className="panel glass">
          <h2>Season leaders</h2>
          {leaders.map(({ label, top }) => top ? (
            <a className="line" key={label} href={`#/roster/${top.p.id}`}>
              <Num player={top.p} />
              <span className="grow"><b>{top.p.name}</b><small>{label}</small></span>
              <span className="score">{top.v}</span>
            </a>
          ) : (
            <div className="line" key={label}>
              <span className="num">–</span>
              <span className="grow muted">Nobody yet<small>{label}</small></span>
              <span className="score">0</span>
            </div>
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

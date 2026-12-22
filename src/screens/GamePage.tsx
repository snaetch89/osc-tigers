import { useState } from 'react'
import { db, must, mustChange } from '../db'
import { byNumber, emptyLine, STAT_KEYS, STATS, sumStats, UNITS, unitOf } from '../model'
import type { Game, Player, StatKey, StatLine, TeamEvent } from '../model'
import { useStore } from '../store'
import { Back, ConfirmSheet, Empty, go, Icon, Num } from '../ui'
import { GameForm } from './EventPage'
import { StatTable } from './Stats'

export function GamePage({ eventId, gameId }: { eventId: string; gameId: string }) {
  const { events, playerById, canEdit, save } = useStore()
  const [sheet, setSheet] = useState<'edit' | 'delete' | null>(null)
  const event = events.find((e) => e.id === eventId)
  const game = event?.games.find((g) => g.id === gameId)
  if (!event || !game) return <Empty title="Game not found"><a className="btn" href="#/events">All events</a></Empty>

  const present = event.attendance.flatMap((a) => playerById.get(a.player_id) ?? []).sort(byNumber)
  const stats = sumStats([game])
  const withStats = present.filter((p) => stats.has(p.id))

  return (
    <>
      <Back to={`events/${eventId}`}>{event.title}</Back>
      <div className="pagehead">
        <h1>vs {game.opponent}</h1>
        {canEdit && (
          <div className="headactions">
            <button className="btn small" onClick={() => setSheet('edit')}>Edit</button>
            <button className="btn small" onClick={() => setSheet('delete')}>Delete</button>
          </div>
        )}
      </div>
      <Scoreboard event={event} game={game} />
      {canEdit && <Tracker event={event} game={game} present={present} stats={stats} />}
      <section className="panel glass">
        <h2>Player stats</h2>
        {withStats.length
          ? <StatTable players={withStats} stats={stats} keys={STAT_KEYS} points />
          : <p className="muted">No stats recorded for this game yet.</p>}
      </section>

      {sheet === 'edit' && <GameForm eventId={eventId} game={game} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && (
        <ConfirmSheet title="Delete game?" action="Delete game" onClose={() => setSheet(null)}
          onConfirm={async () => {
            const ok = await save(() => mustChange(db.from('games').delete().eq('id', gameId).select('id')))
            if (ok) go(`events/${eventId}`)
            return ok
          }}>
          <p>The game against {game.opponent} will be removed with its score and stats. This cannot be undone.</p>
        </ConfirmSheet>
      )}
    </>
  )
}

const patchGame = (eventId: string, gameId: string, f: (g: Game) => Game) =>
  <D extends { events: TeamEvent[] }>(d: D): D => ({
    ...d,
    events: d.events.map((e) => e.id !== eventId ? e : { ...e, games: e.games.map((g) => (g.id === gameId ? f(g) : g)) }),
  })

function Scoreboard({ event, game }: { event: TeamEvent; game: Game }) {
  const { canEdit: editor, save, toast } = useStore()
  // A finished game is locked until it is reopened.
  const canEdit = editor && !game.is_final
  const set = (our_score: number | null, opp_score: number | null) => void save(
    () => mustChange(db.from('games').update({ our_score, opp_score }).eq('id', game.id).select('id')),
    patchGame(event.id, game.id, (g) => ({ ...g, our_score, opp_score })),
  )
  const setFinal = async (is_final: boolean) => {
    // Not shown before it is saved: a win starts the celebration.
    const ok = await save(() => mustChange(db.from('games').update({ is_final }).eq('id', game.id).select('id')))
    if (ok && is_final && game.our_score! <= game.opp_score!) toast('Game finished.')
  }
  const our = game.our_score ?? 0
  const opp = game.opp_score ?? 0
  const clamp = (n: number) => Math.min(999, Math.max(0, n))
  const side = (name: string, score: number | null, change: (n: number) => void) => (
    <div className="side">
      <span className="team">{name}</span>
      <output className="points">{score ?? '–'}</output>
      {canEdit && (
        <div className="steps">
          {[6, 2, 1, -1].map((n) => (
            <button key={n} className="btn" disabled={n < 0 && !score} aria-label={`${name} ${n > 0 ? 'plus' : 'minus'} ${Math.abs(n)}`}
              onClick={() => change(clamp((score ?? 0) + n))}>{n > 0 ? `+${n}` : '−1'}</button>
          ))}
        </div>
      )}
    </div>
  )
  return (
    <section className="scoreboard glass">
      {side('Flag Tigers', game.our_score, (n) => set(n, opp))}
      {side(game.opponent, game.opp_score, (n) => set(our, n))}
      <p className="state">{game.is_final ? 'Final score' : game.our_score === null ? 'Not played yet' : 'In progress'}</p>
      {editor && (
        <div className="clear">
          {game.is_final
            ? <button className="btn small" onClick={() => void setFinal(false)}>Reopen game</button>
            : game.our_score === null
              ? <button className="btn small" onClick={() => set(0, 0)}>Start at 0:0</button>
              : <>
                  <button className="btn" onClick={() => set(null, null)}>Clear score</button>
                  <button className="btn primary" onClick={() => void setFinal(true)}>Finish game</button>
                </>}
        </div>
      )}
    </section>
  )
}

function Tracker({ event, game, present, stats }: {
  event: TeamEvent; game: Game; present: Player[]; stats: Map<string, StatLine>
}) {
  const { save } = useStore()
  const [selected, setSelected] = useState<string | null>(null)
  const [allFor, setAllFor] = useState<string | null>(null)
  const player = present.find((p) => p.id === selected) ?? null

  if (!present.length)
    return (
      <Empty title="Nobody is marked present">
        <p>Mark attendance for this game day and the players show up here for tracking.</p>
        <a className="btn primary" href={`#/events/${event.id}`}>Go to game day</a>
      </Empty>
    )

  const bump = (p: Player, stat: StatKey, delta: 1 | -1) => void save(
    () => must(db.rpc('bump_stat', { p_game: game.id, p_player: p.id, p_stat: stat, p_delta: delta })),
    patchGame(event.id, game.id, (g) => {
      const line = g.player_stats.find((s) => s.player_id === p.id) ?? { ...emptyLine(), player_id: p.id }
      return {
        ...g,
        player_stats: [...g.player_stats.filter((s) => s.player_id !== p.id), { ...line, [stat]: Math.max(0, line[stat] + delta) }],
      }
    }),
  )

  const unit = player && unitOf(player)
  const line = (player && stats.get(player.id)) || emptyLine()
  const own = STAT_KEYS.filter((k) => unit === 'all-purpose' || STATS[k].side === unit || line[k] > 0)
  const keys = allFor === selected ? STAT_KEYS : own

  return (
    <section className="panel glass tracker">
      <h2>{game.is_final ? 'Edit stats' : 'Track stats'}</h2>
      {UNITS.map((u) => {
        const group = present.filter((p) => unitOf(p) === u.id)
        return group.length > 0 && (
          <div className="chips" key={u.id} role="group" aria-label={u.label}>
            <span className="chips-label">{u.label}</span>
            {group.map((p) => (
              <button className="chip" data-unit={u.id} key={p.id} aria-pressed={p.id === selected} onClick={() => setSelected(p.id)}>
                <b>{p.jersey_number ?? '–'}</b>{p.name}
              </button>
            ))}
          </div>
        )
      })}
      {player ? (
        <div className="pad">
          <div className="pad-head"><Num player={player} /><b>{player.name}</b></div>
          <div className="pad-grid">
            {keys.map((k) => (
              <div className="padkey" key={k} data-side={STATS[k].side}>
                <button className="plus" onClick={() => bump(player, k, 1)} aria-label={`Add ${STATS[k].label}`}>
                  <span>{STATS[k].label}</span><output>{line[k]}</output>
                </button>
                <button className="minus" disabled={!line[k]} onClick={() => bump(player, k, -1)} aria-label={`Remove ${STATS[k].label}`}><Icon name="minus" /></button>
              </div>
            ))}
          </div>
          {keys.length < STAT_KEYS.length && <button className="btn small" onClick={() => setAllFor(selected)}>Show all stats</button>}
        </div>
      ) : <p className="muted">Choose a player, then tap a stat to add one.</p>}
    </section>
  )
}

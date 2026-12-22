import { useState } from 'react'
import { db, must, mustChange } from '../db'
import { byNumber, recordOf, recordText, resultOf, SLOTS, sortGames, UNITS, unitOf, wasThere } from '../model'
import type { Player, SlotId, TeamEvent } from '../model'
import { useStore } from '../store'
import { Back, ConfirmSheet, Empty, Field, FormSheet, go, Icon, Num, Segments, Sheet, time, whenWhere } from '../ui'
import { EventForm } from './Events'

type Tab = 'attendance' | 'lineup' | 'games'
// Remembered per event, so coming back from a game opens the games tab again.
const lastTab = new Map<string, Tab>()

export function EventPage({ id }: { id: string }) {
  const { events, canEdit, save } = useStore()
  const event = events.find((e) => e.id === id)
  const [tab, setTabState] = useState<Tab>(lastTab.get(id) ?? 'attendance')
  const [sheet, setSheet] = useState<'edit' | 'delete' | null>(null)
  if (!event) return <Empty title="Event not found"><a className="btn" href="#/events">All events</a></Empty>
  const setTab = (t: Tab) => { lastTab.set(id, t); setTabState(t) }

  return (
    <>
      <Back to="events">Events</Back>
      <div className="pagehead">
        <div>
          <h1>{event.title}</h1>
          <p className="muted">{whenWhere(event)}</p>
          {event.maps_url && (
            <a className="btn small maplink" href={event.maps_url} target="_blank" rel="noreferrer"><Icon name="pin" size={18} />Open in Google Maps</a>
          )}
        </div>
        {canEdit && (
          <div className="headactions">
            <button className="btn small" onClick={() => setSheet('edit')}>Edit</button>
            <button className="btn small" onClick={() => setSheet('delete')}>Delete</button>
          </div>
        )}
      </div>
      {event.type === 'gameday' && (
        <Segments label="Game day section" value={tab} onChange={setTab}
          options={[{ id: 'attendance', label: 'Attendance' }, { id: 'lineup', label: 'Lineup' }, { id: 'games', label: 'Games & stats' }]} />
      )}
      {(event.type === 'practice' || tab === 'attendance') && <Attendance event={event} />}
      {event.type === 'gameday' && tab === 'lineup' && <Lineup event={event} toAttendance={() => setTab('attendance')} />}
      {event.type === 'gameday' && tab === 'games' && <Games event={event} />}

      {sheet === 'edit' && <EventForm event={event} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && (
        <ConfirmSheet title="Delete event?" action="Delete event" onClose={() => setSheet(null)}
          onConfirm={async () => {
            const ok = await save(() => mustChange(db.from('events').delete().eq('id', id).select('id')))
            if (ok) go('events')
            return ok
          }}>
          <p>{event.title} will be removed with its attendance{event.type === 'gameday' && ', lineup, games and stats'}. This cannot be undone.</p>
        </ConfirmSheet>
      )}
    </>
  )
}

const patchEvent = (id: string, f: (e: TeamEvent) => TeamEvent) =>
  <D extends { events: TeamEvent[] }>(d: D): D => ({ ...d, events: d.events.map((e) => (e.id === id ? f(e) : e)) })

// ---------------------------------------------------------------- attendance
function Attendance({ event }: { event: TeamEvent }) {
  const { roster, playerById, canEdit, save } = useStore()
  const present = event.attendance.flatMap((a) => playerById.get(a.player_id) ?? [])
  // Former players stay listed on events they attended.
  const listed = canEdit ? [...roster, ...present.filter((p) => !roster.includes(p))] : present

  const toggle = (p: Player) => {
    const there = wasThere(event, p.id)
    void save(
      () => there
        ? mustChange(db.from('attendance').delete().eq('event_id', event.id).eq('player_id', p.id).select('player_id'))
        : must(db.from('attendance').upsert({ event_id: event.id, player_id: p.id }, { ignoreDuplicates: true })),
      patchEvent(event.id, (e) => ({
        ...e,
        attendance: there ? e.attendance.filter((a) => a.player_id !== p.id) : [...e.attendance, { player_id: p.id }],
        lineup_slots: there ? e.lineup_slots.filter((l) => l.player_id !== p.id) : e.lineup_slots,
      })),
    )
  }
  const missing = roster.filter((p) => !wasThere(event, p.id))

  if (!listed.length)
    return canEdit ? (
      <Empty title="The roster is empty"><p>Add your players first, then mark who was there.</p><a className="btn primary" href="#/roster">Open roster</a></Empty>
    ) : (
      <Empty title="No attendance yet"><p>The coach has not marked anyone as present.</p></Empty>
    )

  return (
    <>
      <div className="summary glass">
        <p><b className="big">{present.length}</b> of {listed.length > present.length ? listed.length : Math.max(roster.length, present.length)} players present</p>
        {canEdit && missing.length > 0 && (
          <button className="btn small" onClick={() => void save(
            () => must(db.from('attendance').upsert(missing.map((p) => ({ event_id: event.id, player_id: p.id })), { ignoreDuplicates: true })),
            patchEvent(event.id, (e) => ({ ...e, attendance: [...e.attendance, ...missing.map((p) => ({ player_id: p.id }))] })),
          )}>Mark all present</button>
        )}
      </div>
      <div className="columns">
        {UNITS.map((u) => {
          const group = listed.filter((p) => unitOf(p) === u.id).sort(byNumber)
          return group.length > 0 && (
            <section className="panel glass" key={u.id}>
              <h2>{u.label}</h2>
              {group.map((p) => canEdit ? (
                <button className="line" key={p.id} role="checkbox" aria-checked={wasThere(event, p.id)} onClick={() => toggle(p)}>
                  <Num player={p} /><span className="grow"><b>{p.name}</b></span>
                  <span className="tick"><Icon name="check" /></span>
                </button>
              ) : (
                <a className="line" key={p.id} href={`#/roster/${p.id}`}>
                  <Num player={p} /><span className="grow"><b>{p.name}</b></span>
                </a>
              ))}
            </section>
          )
        })}
      </div>
    </>
  )
}

// ---------------------------------------------------------------- lineup
function Lineup({ event, toAttendance }: { event: TeamEvent; toAttendance: () => void }) {
  const { playerById, canEdit, save } = useStore()
  const [picking, setPicking] = useState<SlotId | null>(null)
  const present = event.attendance.flatMap((a) => playerById.get(a.player_id) ?? []).sort(byNumber)
  const inSlot = (s: SlotId) => event.lineup_slots.find((l) => l.slot === s)?.player_id

  if (!present.length)
    return (
      <Empty title="Mark attendance first">
        <p>Only players marked present for this game day can be in the lineup.</p>
        {canEdit && <button className="btn primary" onClick={toAttendance}>Go to attendance</button>}
      </Empty>
    )

  const slot = SLOTS.find((s) => s.id === picking)
  const sameSide = slot ? SLOTS.filter((s) => s.side === slot.side).map((s) => s.id as SlotId) : []
  const assign = (playerId: string | null) => {
    if (!slot) return
    setPicking(null)
    void save(
      async () => {
        // A player can only stand once per side, so leave the old spot first.
        if (playerId) await must(db.from('lineup_slots').delete().eq('event_id', event.id).eq('side', slot.side).eq('player_id', playerId))
        if (playerId) await must(db.from('lineup_slots').upsert({ event_id: event.id, slot: slot.id, player_id: playerId }))
        else await mustChange(db.from('lineup_slots').delete().eq('event_id', event.id).eq('slot', slot.id).select('slot'))
      },
      patchEvent(event.id, (e) => ({
        ...e,
        lineup_slots: [
          ...e.lineup_slots.filter((l) => l.slot !== slot.id && !(playerId === l.player_id && sameSide.includes(l.slot))),
          ...(playerId ? [{ slot: slot.id, player_id: playerId }] : []),
        ],
      })),
    )
  }

  const candidates = slot
    ? [...present].sort((a, b) => Number(b.positions.includes(slot.pos)) - Number(a.positions.includes(slot.pos)))
    : []

  return (
    <>
      <div className="fields">
        {(['offense', 'defense'] as const).map((side) => (
          <section className="panel glass" key={side}>
            <h2>{side === 'offense' ? 'Offense' : 'Defense'}</h2>
            <div className="field-view" data-side={side}>
              {SLOTS.filter((s) => s.side === side).map((s) => {
                const p = playerById.get(inSlot(s.id) ?? '')
                const inner = (
                  <>
                    <span className="spot-num">{p ? (p.jersey_number ?? s.pos) : canEdit ? <Icon name="plus" /> : ''}</span>
                    <span className="spot-name">{p ? p.name : s.pos}</span>
                    {p && <small>{s.pos}</small>}
                  </>
                )
                const pos = { left: `${s.x}%`, top: `${s.y}%` }
                return canEdit
                  ? <button className="spot" data-filled={!!p} style={pos} key={s.id} onClick={() => setPicking(s.id)} aria-label={`${s.pos}: ${p?.name ?? 'choose player'}`}>{inner}</button>
                  : <div className="spot" data-filled={!!p} style={pos} key={s.id}>{inner}</div>
              })}
            </div>
          </section>
        ))}
      </div>
      {slot && (
        <Sheet title={{ QB: 'Quarterback', C: 'Center', WR: 'Wide Receiver', S: 'Safety', CB: 'Cornerback', BL: 'Blitzer' }[slot.pos]} onClose={() => setPicking(null)}>
          <div className="picklist">
            {candidates.map((p) => {
              const other = event.lineup_slots.find((l) => l.player_id === p.id && sameSide.includes(l.slot))
              return (
                <button className="line" key={p.id} onClick={() => assign(p.id)}>
                  <Num player={p} />
                  <span className="grow"><b>{p.name}</b><small>{p.positions.join(', ')}</small></span>
                  {other && <small className="muted">{other.slot === slot.id ? 'Selected' : `Now ${other.slot}`}</small>}
                </button>
              )
            })}
          </div>
          {inSlot(slot.id) && <button className="btn wide" onClick={() => assign(null)}>Clear this spot</button>}
        </Sheet>
      )}
    </>
  )
}

// ---------------------------------------------------------------- games
function Games({ event }: { event: TeamEvent }) {
  const { canEdit } = useStore()
  const [adding, setAdding] = useState(false)
  const record = recordOf(event.games)
  return (
    <>
      <div className="summary glass">
        <p><b className="big">{recordText(record)}</b> on this game day</p>
        {canEdit && <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={18} />Add game</button>}
      </div>
      {!event.games.length && <Empty title="No games yet"><p>{canEdit ? 'Add each opponent of the day, then enter score and stats per game.' : 'Games of this day will show up here.'}</p></Empty>}
      <div className="columns">
        {sortGames(event.games).map((g) => {
          const r = resultOf(g)
          return (
            <a className="gamecard glass" key={g.id} href={`#/events/${event.id}/games/${g.id}`}>
              <span className="grow"><b>{g.opponent}</b><small>{[time(g.kickoff), r ? 'Final' : g.our_score === null ? 'Not played yet' : 'In progress'].filter(Boolean).join(' · ')}</small></span>
              {g.our_score !== null && <span className="score">{g.our_score}:{g.opp_score}</span>}
              {r && <span className="result" data-r={r}>{r}</span>}
              <Icon name="next" />
            </a>
          )
        })}
      </div>
      {adding && <GameForm eventId={event.id} onClose={() => setAdding(false)} />}
    </>
  )
}

export function GameForm({ eventId, game, onClose }: {
  eventId: string; game?: { id: string; opponent: string; kickoff: string | null }; onClose: () => void
}) {
  const { save } = useStore()
  const [opponent, setOpponent] = useState(game?.opponent ?? '')
  const [kickoff, setKickoff] = useState(time(game?.kickoff ?? null))
  return (
    <FormSheet title={game ? 'Edit game' : 'Add game'} submit={game ? 'Save changes' : 'Add game'} disabled={!opponent.trim()} onClose={onClose}
      onSubmit={() => {
        const row = { opponent: opponent.trim(), kickoff: kickoff || null }
        return save(() => game
          ? mustChange(db.from('games').update(row).eq('id', game.id).select('id'))
          : must(db.from('games').insert({ event_id: eventId, ...row })))
      }}>
      <Field label="Opponent"><input autoFocus value={opponent} maxLength={60} onChange={(e) => setOpponent(e.target.value)} /></Field>
      <Field label="Kickoff"><input type="time" value={kickoff} onChange={(e) => setKickoff(e.target.value)} /></Field>
    </FormSheet>
  )
}

import { useState } from 'react'
import { db, DbError, must, mustChange } from '../db'
import { byNumber, emptyLine, isCounted, pointsOf, POSITIONS, rateOf, STAT_KEYS, STATS, sumStats, today, topRanks, UNITS, unitOf, wasThere, weeksAbsent } from '../model'
import type { Player, Position } from '../model'
import { useStore } from '../store'
import { AbsentTag, Back, ConfirmSheet, DateBlock, dateShort, Empty, Field, FormSheet, go, Icon, Meter, Num, pct } from '../ui'

const positionText = (p: Player) => p.positions.map((x) => POSITIONS[x].label).join(', ')

export function Roster() {
  const { roster, players, events, canEdit, archived, save } = useStore()
  const [adding, setAdding] = useState(false)
  const former = players.filter((p) => !p.active).sort(byNumber)

  return (
    <>
      <div className="pagehead">
        <h1>Roster</h1>
        {canEdit && <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={18} />Add player</button>}
      </div>
      {!roster.length && <Empty title="No players yet"><p>{canEdit ? 'Add your players with number and positions.' : 'The roster will show up here.'}</p></Empty>}
      <div className="columns">
        {UNITS.map((u) => {
          const group = roster.filter((p) => unitOf(p) === u.id).sort(byNumber)
          return group.length > 0 && (
            <section className="panel glass" key={u.id}>
              <h2>{u.label}<span className="count">{group.length}</span></h2>
              {group.map((p) => {
                const weeks = archived ? null : weeksAbsent(p, events)
                return (
                  <a className="line" key={p.id} href={`#/roster/${p.id}`} data-absent={weeks !== null}>
                    <Num player={p} />
                    <span className="grow"><b>{p.name}</b><small>{positionText(p)}</small>{weeks !== null && <AbsentTag weeks={weeks} />}</span>
                    <span className="score" title="Practice attendance">{pct(rateOf(p, events, 'practice'))}</span>
                  </a>
                )
              })}
            </section>
          )
        })}
      </div>
      {roster.length > 0 && <p className="muted note glass">The percentage is practice attendance this season.</p>}
      {canEdit && former.length > 0 && (
        <section className="panel glass">
          <h2>Former players</h2>
          {former.map((p) => (
            <div className="line" key={p.id}>
              <Num player={p} />
              <span className="grow"><b>{p.name}</b><small>{positionText(p)}</small></span>
              <button className="btn small" onClick={() => void save(() => mustChange(db.from('players').update({ active: true }).eq('id', p.id).select('id')))}>Bring back</button>
            </div>
          ))}
        </section>
      )}
      {adding && <PlayerForm onClose={() => setAdding(false)} />}
    </>
  )
}

/** Shown next to a stat when the player is in the team's top 3. */
const TopTag = ({ rank }: { rank?: number }) =>
  rank ? <span className="top-tag" data-rank={rank}>{['1st', '2nd', '3rd'][rank - 1]}<span className="sr"> in the team</span></span> : null

export function PlayerPage({ id }: { id: string }) {
  const { playerById, events, canEdit, archived, save } = useStore()
  const [sheet, setSheet] = useState<'edit' | 'remove' | null>(null)
  const p = playerById.get(id)
  if (!p) return <Empty title="Player not found"><a className="btn" href="#/roster">Open roster</a></Empty>

  const practice = rateOf(p, events, 'practice')
  const gameday = rateOf(p, events, 'gameday')
  const teamStats = sumStats(events.flatMap((e) => e.games))
  const stats = teamStats.get(id) ?? emptyLine()
  const top = topRanks(teamStats, id)
  const unit = unitOf(p)
  const keys = STAT_KEYS.filter((k) => unit === 'all-purpose' || STATS[k].side === unit || stats[k] > 0)
  const weeks = archived || !p.active ? null : weeksAbsent(p, events)
  const history = events.filter((e) => isCounted(e)).reverse()

  return (
    <>
      <Back to="roster">Roster</Back>
      <div className="pagehead">
        <div className="playerhead">
          <Num player={p} />
          <div>
            <h1>{p.name}</h1>
            <p className="muted">{positionText(p)}{!p.active && ' · Former player'}</p>
          </div>
        </div>
        {canEdit && (
          <div className="headactions">
            <button className="btn small" onClick={() => setSheet('edit')}>Edit</button>
            {p.active && <button className="btn small" onClick={() => setSheet('remove')}>Remove</button>}
          </div>
        )}
      </div>
      <div className="columns">
        <section className="panel glass">
          <h2>Attendance</h2>
          {([['Practices', practice], ['Game days', gameday]] as const).map(([label, r]) => (
            <div className="line" key={label}>
              <span className="grow"><b>{label}</b><Meter value={r.pct} /><small>{r.attended} of {r.total}</small></span>
              <span className="score">{pct(r)}</span>
            </div>
          ))}
          {weeks !== null && <AbsentTag weeks={weeks} />}
          {p.joined_on && <p className="muted">Counted from {dateShort(p.joined_on)}.</p>}
        </section>
        <section className="panel glass">
          <h2>Season stats</h2>
          <dl className="statlist">
            {(unit !== 'defense' || pointsOf(stats) > 0) && <div><dt>Total Points</dt><dd>{pointsOf(stats)}<TopTag rank={top.points} /></dd></div>}
            {keys.map((k) => <div key={k}><dt>{STATS[k].label}</dt><dd>{stats[k]}<TopTag rank={top[k]} /></dd></div>)}
          </dl>
        </section>
        {history.length > 0 && (
          <section className="panel glass">
            <h2>Events</h2>
            {history.map((e) => (
              <a className="line" key={e.id} href={`#/events/${e.id}`}>
                <DateBlock date={e.event_date} />
                <span className="grow"><b>{e.title}</b><small>{e.type === 'gameday' ? 'Game day' : 'Practice'}</small></span>
                <span className="was" data-there={wasThere(e, id)}>{wasThere(e, id) ? 'Present' : 'Absent'}</span>
              </a>
            ))}
          </section>
        )}
      </div>
      {sheet === 'edit' && <PlayerForm player={p} onClose={() => setSheet(null)} />}
      {sheet === 'remove' && (
        <ConfirmSheet title={`Remove ${p.name}?`} action="Remove player" onClose={() => setSheet(null)}
          onConfirm={async () => {
            const ok = await save(async () => {
              try {
                await mustChange(db.from('players').delete().eq('id', id).select('id'))
              } catch (e) {
                // Has attendance somewhere: keep the player for the history.
                if (!(e instanceof DbError && e.code === '23503')) throw e
                await mustChange(db.from('players').update({ active: false }).eq('id', id).select('id'))
              }
            })
            if (ok) go('roster')
            return ok
          }}>
          <p>{p.name} leaves the roster. Past attendance and stats are kept, and you can bring the player back under “Former players”.</p>
        </ConfirmSheet>
      )}
    </>
  )
}

function PlayerForm({ player, onClose }: { player?: Player; onClose: () => void }) {
  const { save, events } = useStore()
  const [name, setName] = useState(player?.name ?? '')
  const [number, setNumber] = useState(player?.jersey_number?.toString() ?? '')
  const [positions, setPositions] = useState<Position[]>(player?.positions ?? [])
  // Once practices have been counted, a new player is most likely a late joiner.
  const [joined, setJoined] = useState(player ? (player.joined_on ?? '') : events.some((e) => isCounted(e)) ? today() : '')
  const toggle = (x: Position) => setPositions((ps) => (ps.includes(x) ? ps.filter((y) => y !== x) : [...ps, x]))

  return (
    <FormSheet title={player ? 'Edit player' : 'Add player'} submit={player ? 'Save changes' : 'Add player'}
      disabled={!name.trim() || !positions.length} onClose={onClose}
      onSubmit={() => {
        const row = {
          name: name.trim(),
          jersey_number: number === '' ? null : Number(number),
          positions: (Object.keys(POSITIONS) as Position[]).filter((x) => positions.includes(x)),
          joined_on: joined || null,
        }
        return save(() => player
          ? mustChange(db.from('players').update(row).eq('id', player.id).select('id'))
          : must(db.from('players').insert(row)))
      }}>
      <div className="two wide-first">
        <Field label="Name"><input autoFocus={!player} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Number"><input type="number" inputMode="numeric" min={0} max={999} value={number} onChange={(e) => setNumber(e.target.value)} /></Field>
      </div>
      {(['offense', 'defense'] as const).map((side) => (
        <fieldset key={side}>
          <legend>{side === 'offense' ? 'Offense' : 'Defense'}</legend>
          <div className="chips">
            {(Object.keys(POSITIONS) as Position[]).filter((x) => POSITIONS[x].side === side).map((x) => (
              <button type="button" className="chip" data-unit={side} key={x} aria-pressed={positions.includes(x)} onClick={() => toggle(x)}>{POSITIONS[x].label}</button>
            ))}
          </div>
        </fieldset>
      ))}
      <p className="muted">{positions.length ? `Listed as ${UNITS.find((u) => u.id === unitOf({ positions }))!.label}.` : 'Pick one or more positions. Offense plus defense makes an All-Purpose player.'}</p>
      <Field label="Count attendance from" hint="Leave empty to count the whole season."><input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} /></Field>
    </FormSheet>
  )
}

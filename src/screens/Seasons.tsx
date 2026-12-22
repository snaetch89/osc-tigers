import { useState } from 'react'
import { db, must, mustChange } from '../db'
import type { Season } from '../model'
import { useStore } from '../store'
import { dateShort, Field, FormSheet, go, Icon } from '../ui'

export function Seasons() {
  const { seasons, season, editor, viewSeason } = useStore()
  const [renaming, setRenaming] = useState<Season | null>(null)
  const [closing, setClosing] = useState(false)
  const open = seasons.find((s) => !s.closed_at)
  const past = seasons.filter((s) => s.closed_at)
  const show = async (id: string | null) => { await viewSeason(id); go('') }

  return (
    <>
      <div className="pagehead"><h1>Seasons</h1></div>
      {open && (
        <section className="panel glass">
          <h2>Current season</h2>
          <button className="line" onClick={() => show(null)}>
            <span className="grow"><b>{open.name}</b><small>Since {dateShort(open.started_on)}</small></span>
            <Icon name="next" />
          </button>
          {editor && (
            <div className="row-actions">
              <button className="btn" onClick={() => setRenaming(open)}>Rename</button>
              <button className="btn" onClick={() => setClosing(true)}>Close season</button>
            </div>
          )}
        </section>
      )}
      <section className="panel glass">
        <h2>Past seasons</h2>
        {!past.length && <p className="muted">Closed seasons are kept here with their events, stats and roster.</p>}
        {past.map((s) => (
          <div className="line" key={s.id}>
            <button className="line grow bare" onClick={() => show(s.id)}>
              <span className="grow"><b>{s.name}</b><small>{dateShort(s.started_on)} to {dateShort(s.closed_at!.slice(0, 10))}</small></span>
              {s.id === season.id ? <small className="muted">Viewing</small> : <Icon name="next" />}
            </button>
            {editor && <button className="btn small" onClick={() => setRenaming(s)}>Rename</button>}
          </div>
        ))}
      </section>
      {renaming && <RenameSheet season={renaming} onClose={() => setRenaming(null)} />}
      {closing && open && <CloseSheet season={open} onClose={() => setClosing(false)} />}
    </>
  )
}

function RenameSheet({ season, onClose }: { season: Season; onClose: () => void }) {
  const { save } = useStore()
  const [name, setName] = useState(season.name)
  return (
    <FormSheet title="Rename season" submit="Save name" disabled={!name.trim()} onClose={onClose}
      onSubmit={() => save(() => mustChange(db.from('seasons').update({ name: name.trim() }).eq('id', season.id).select('id')))}>
      <Field label="Season name"><input autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
    </FormSheet>
  )
}

function CloseSheet({ season, onClose }: { season: Season; onClose: () => void }) {
  const { save, viewSeason, toast } = useStore()
  const [name, setName] = useState('')
  return (
    <FormSheet title={`Close ${season.name}?`} submit="Close season and start new one" disabled={!name.trim()} onClose={onClose}
      onSubmit={async () => {
        const ok = await save(() => must(db.rpc('close_season', { p_new_name: name.trim() })))
        if (ok) { await viewSeason(null); toast(`${season.name} is closed. ${name.trim()} has started.`); go('') }
        return ok
      }}>
      <div className="prose">
        <p>{season.name} moves to the archive with all events, stats and its roster. It stays visible but can no longer be changed, and closing cannot be undone.</p>
        <p>The new season starts with the same roster and no events, stats or attendance.</p>
      </div>
      <Field label="Name of the new season"><input autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></Field>
    </FormSheet>
  )
}

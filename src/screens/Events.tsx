import { useState } from 'react'
import { db, must, mustChange } from '../db'
import { isTaken, recordOf, recordText, today } from '../model'
import type { TeamEvent } from '../model'
import { useStore } from '../store'
import { DateBlock, Empty, Field, FormSheet, go, Icon, Segments, time } from '../ui'

export function Events() {
  const { events, canEdit } = useStore()
  const [filter, setFilter] = useState<'all' | TeamEvent['type']>('all')
  const [adding, setAdding] = useState(false)
  const shown = events.filter((e) => filter === 'all' || e.type === filter)
  // Today's event stays on top until its day is over.
  const upcoming = shown.filter((e) => e.event_date >= today())
  const past = shown.filter((e) => e.event_date < today()).reverse()

  return (
    <>
      <div className="pagehead">
        <h1>Events</h1>
        {canEdit && <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={18} />Add event</button>}
      </div>
      <Segments label="Event type" value={filter} onChange={setFilter}
        options={[{ id: 'all', label: 'All' }, { id: 'practice', label: 'Practices' }, { id: 'gameday', label: 'Game days' }]} />
      {!shown.length && (
        <Empty title="No events yet">
          <p>{canEdit ? 'Add your first practice or game day. You can mark attendance as soon as it exists.' : 'Practices and game days will show up here.'}</p>
        </Empty>
      )}
      {upcoming.length > 0 && <EventList title="Upcoming" events={upcoming} />}
      {past.length > 0 && <EventList title="Past" events={past} />}
      {adding && <EventForm onClose={() => setAdding(false)} />}
    </>
  )
}

function EventList({ title, events }: { title: string; events: TeamEvent[] }) {
  return (
    <section className="panel glass">
      <h2>{title}</h2>
      {events.map((e) => {
        const record = recordOf(e.games)
        const played = record.w + record.l + record.t > 0
        return (
          <a className="line" key={e.id} href={`#/events/${e.id}`}>
            <DateBlock date={e.event_date} />
            <span className="grow">
              <b>{e.title}</b>
              <small>
                {[
                  e.type === 'gameday' ? 'Game day' : 'Practice',
                  time(e.start_time),
                  isTaken(e) ? `${e.attendance.length} present` : e.event_date <= today() && 'Attendance open',
                ].filter(Boolean).join(' · ')}
              </small>
            </span>
            {played && <span className="score">{recordText(record)}</span>}
            <Icon name="next" />
          </a>
        )
      })}
    </section>
  )
}

export function EventForm({ event, onClose }: { event?: TeamEvent; onClose: () => void }) {
  const { season, save } = useStore()
  const [type, setType] = useState<TeamEvent['type']>(event?.type ?? 'practice')
  const [title, setTitle] = useState(event?.title ?? '')
  const [date, setDate] = useState(event?.event_date ?? today())
  const [start, setStart] = useState(time(event?.start_time ?? null))
  const [location, setLocation] = useState(event?.location ?? '')
  const fallback = type === 'gameday' ? 'Game day' : 'Practice'

  return (
    <FormSheet
      title={event ? 'Edit event' : 'Add event'} submit={event ? 'Save changes' : 'Add event'} onClose={onClose}
      onSubmit={async () => {
        const row = { title: title.trim() || fallback, event_date: date, start_time: start || null, location: location.trim() || null }
        if (event) return save(() => mustChange(db.from('events').update(row).eq('id', event.id).select('id')))
        const id = crypto.randomUUID()
        const ok = await save(() => must(db.from('events').insert({ id, type, season_id: season.id, ...row })))
        if (ok) go(`events/${id}`)
        return ok
      }}
    >
      {!event && (
        <Segments label="Event type" value={type} onChange={setType}
          options={[{ id: 'practice', label: 'Practice' }, { id: 'gameday', label: 'Game day' }]} />
      )}
      <Field label="Title"><input value={title} maxLength={80} placeholder={fallback} onChange={(e) => setTitle(e.target.value)} /></Field>
      <div className="two">
        <Field label="Date"><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Start"><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
      </div>
      <Field label="Location"><input value={location} maxLength={120} onChange={(e) => setLocation(e.target.value)} /></Field>
    </FormSheet>
  )
}

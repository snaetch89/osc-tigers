import { useEffect, useState } from 'react'
import { db, must, mustChange } from '../db'
import { isTaken, linkIn, PRACTICE_LOCATIONS, PRACTICE_START, practiceTitle, recordOf, recordText, today } from '../model'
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

const NEW = '__new__'

export function EventForm({ event, onClose }: { event?: TeamEvent; onClose: () => void }) {
  const { season, events, save } = useStore()
  const [type, setType] = useState<TeamEvent['type']>(event?.type ?? 'practice')
  const [date, setDate] = useState(event?.event_date ?? today())
  const practice = type === 'practice'
  // Null: not touched, so the standard for this type and date applies.
  const [ownTitle, setTitle] = useState(event && event.title !== practiceTitle(event.event_date) ? event.title : null)
  const [ownStart, setStart] = useState(event ? time(event.start_time) : null)
  const [ownLocation, setLocation] = useState(event ? (event.location ?? '') : null)
  const [adding, setAdding] = useState(false)
  const [maps, setMaps] = useState(event?.maps_url ?? '')

  const title = ownTitle ?? (practice ? practiceTitle(date) : '')
  const start = ownStart ?? (practice ? PRACTICE_START : '')
  const location = ownLocation ?? (practice ? PRACTICE_LOCATIONS[0] : '')

  // Locations of practices in every season, so a new one only has to be typed once.
  const [used, setUsed] = useState<string[]>(events.flatMap((e) => (e.type === 'practice' && e.location) || []))
  useEffect(() => {
    db.from('events').select('location').eq('type', 'practice').not('location', 'is', null).then(({ data }) => {
      if (data) setUsed((u) => [...u, ...data.map((d) => d.location as string)])
    })
  }, [])
  const places = [...new Set([...PRACTICE_LOCATIONS, ...used, ...(location && !adding ? [location] : [])])]
  const badLink = maps.trim() !== '' && !linkIn(maps)

  return (
    <FormSheet
      title={event ? 'Edit event' : 'Add event'} submit={event ? 'Save changes' : 'Add event'} onClose={onClose}
      disabled={badLink || !date}
      onSubmit={async () => {
        const row = {
          title: title.trim() || (practice ? practiceTitle(date) : 'Game day'),
          event_date: date, start_time: start || null, location: location.trim() || null,
          maps_url: practice ? (event?.maps_url ?? null) : linkIn(maps),
        }
        if (event) return save(() => mustChange(db.from('events').update(row).eq('id', event.id).select('id')))
        const id = crypto.randomUUID()
        const ok = await save(() => must(db.from('events').insert({ id, type, season_id: season.id, ...row })))
        if (ok) go(`events/${id}`)
        return ok
      }}
    >
      {!event && (
        <Segments label="Event type" value={type} onChange={(t) => { setType(t); setLocation(null); setAdding(false) }}
          options={[{ id: 'practice', label: 'Practice' }, { id: 'gameday', label: 'Game day' }]} />
      )}
      <Field label="Title"><input value={title} maxLength={80} placeholder={practice ? practiceTitle(date) : 'Game day'} onChange={(e) => setTitle(e.target.value)} /></Field>
      <div className="two">
        <Field label="Date"><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Start"><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
      </div>
      {practice ? (
        <>
          <Field label="Location">
            <select value={adding ? NEW : location} onChange={(e) => {
              const isNew = e.target.value === NEW
              setAdding(isNew)
              setLocation(isNew ? '' : e.target.value)
            }}>
              {places.map((p) => <option key={p}>{p}</option>)}
              {event && !event.location && <option value="">No location</option>}
              <option value={NEW}>Add new location…</option>
            </select>
          </Field>
          {adding && <Field label="New location"><input autoFocus required value={location} maxLength={120} onChange={(e) => setLocation(e.target.value)} /></Field>}
        </>
      ) : (
        <>
          <Field label="Location"><input value={location} maxLength={120} onChange={(e) => setLocation(e.target.value)} /></Field>
          <Field label="Google Maps link" hint="In Google Maps, open the place, choose Share and paste the link here.">
            <input inputMode="url" autoComplete="off" value={maps} maxLength={1000} onChange={(e) => setMaps(e.target.value)} />
          </Field>
          {badLink && <p className="error" role="alert">That is not a link. It should start with https://</p>}
        </>
      )}
    </FormSheet>
  )
}

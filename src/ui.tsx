import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { unitOf } from './model'
import type { Player, Rate, TeamEvent } from './model'

// ---------------------------------------------------------------- routing
export const go = (path: string) => { location.hash = path }

export function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  const [parts, setParts] = useState(read)
  useEffect(() => {
    const on = () => { setParts(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return parts
}

// ---------------------------------------------------------------- icons
const PATHS = {
  home: 'M4 11.5 12 5l8 6.5M6 10v9h4.5v-5h3v5H18v-9',
  events: 'M5 6.5h14V19H5zM5 10.5h14M9 4v4M15 4v4',
  stats: 'M5 19v-6M10 19V9M15 19v-8M20 19V5',
  roster: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11ZM3 19c.4-3.2 2.8-5 6-5s5.6 1.8 6 5M16 5a3 3 0 0 1 0 5.8M17.5 14.3c2 .6 3.2 2.2 3.5 4.7',
  seasons: 'M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H4.5c0 3 1.3 4.5 3.7 4.7M16 5.5h3.5c0 3-1.3 4.5-3.7 4.7M12 13v4M8.5 20h7M9.5 17h5v3h-5z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  close: 'M6 6l12 12M18 6 6 18',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  out: 'M9 6h9v9M18 6 7 17',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
  snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  pin: 'M12 21c4-4.6 6.5-8 6.5-11a6.5 6.5 0 0 0-13 0c0 3 2.5 6.4 6.5 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  edit: 'm5 19 .8-3.8L16 5l3 3L8.8 18.2z',
}
export type IconName = keyof typeof PATHS
export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

// ---------------------------------------------------------------- formatting
const asDate = (d: string) => new Date(`${d}T12:00:00`)
export const dateLong = (d: string) =>
  asDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const dateShort = (d: string) =>
  asDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const time = (t: string | null) => t?.slice(0, 5) ?? ''
export const pct = (r: Rate) => (r.pct === null ? '–' : `${r.pct}%`)
export const whenWhere = (e: TeamEvent) =>
  [dateLong(e.event_date), time(e.start_time), e.location].filter(Boolean).join(' · ')

// ---------------------------------------------------------------- small parts
export const Num = ({ player }: { player: Player }) => (
  <span className="num" data-unit={unitOf(player)}>{player.jersey_number ?? '–'}</span>
)

export const AbsentTag = ({ weeks }: { weeks: number }) => (
  <span className="absent-tag">{weeks} weeks without practice</span>
)

export const TypeTag = ({ type }: { type: TeamEvent['type'] }) => (
  <span className="type-tag" data-type={type}>{type === 'gameday' ? 'Game day' : 'Practice'}</span>
)

export function DateBlock({ date }: { date: string }) {
  const d = asDate(date)
  return (
    <span className="dateblock">
      <b>{d.getDate()}</b>
      {d.toLocaleDateString('en-GB', { month: 'short' })}
    </span>
  )
}

export function Segments<T extends string>({ label, options, value, onChange }: {
  label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void
}) {
  return (
    <div className="segments glass" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  )
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty glass"><h3>{title}</h3>{children}</div>
)

export const Meter = ({ value }: { value: number | null }) => (
  <span className="meter" aria-hidden="true"><i style={{ '--v': (value ?? 0) / 100 } as CSSProperties} /></span>
)

export const Back = ({ to, children }: { to: string; children: ReactNode }) => (
  <a className="back" href={`#/${to}`}><Icon name="back" size={18} />{children}</a>
)

// ---------------------------------------------------------------- sheets
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { if (!ref.current!.open) ref.current!.showModal() }, [])
  return (
    <dialog
      ref={ref} className="sheet" aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <header>
          <h2 id={id}>{title}</h2>
          <button className="iconbtn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
)

/** Form in a sheet. `onSubmit` returns true when the sheet may close. */
export function FormSheet({ title, submit, disabled, onSubmit, onClose, children }: {
  title: string; submit: string; disabled?: boolean
  onSubmit: () => Promise<boolean>; onClose: () => void; children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (await onSubmit()) onClose()
    else setBusy(false)
  }
  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={send}>
        {children}
        <button className="btn primary wide" disabled={busy || disabled}>{submit}</button>
      </form>
    </Sheet>
  )
}

export function ConfirmSheet({ title, action, onConfirm, onClose, children }: {
  title: string; action: string; onConfirm: () => Promise<boolean>; onClose: () => void; children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="prose">{children}</div>
      <div className="row-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button
          className="btn danger" disabled={busy}
          onClick={async () => { setBusy(true); if (await onConfirm()) onClose(); else setBusy(false) }}
        >{action}</button>
      </div>
    </Sheet>
  )
}

import { useEffect, useState } from 'react'
import { db, login, logout, mustChange } from './db'
import { EventPage } from './screens/EventPage'
import { Events } from './screens/Events'
import { GamePage } from './screens/GamePage'
import { Home } from './screens/Home'
import { Links } from './screens/Links'
import { PlayerPage, Roster } from './screens/Roster'
import { Seasons } from './screens/Seasons'
import { Stats } from './screens/Stats'
import { useStore } from './store'
import { Logo } from './theme'
import { Empty, Field, FormSheet, go, Icon, useRoute } from './ui'
import type { IconName } from './ui'
import { VictoryWatch } from './Victory'

const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '', label: 'Home', icon: 'home' },
  { path: 'events', label: 'Events', icon: 'events' },
  { path: 'stats', label: 'Stats', icon: 'stats' },
  { path: 'roster', label: 'Roster', icon: 'roster' },
  { path: 'links', label: 'Links', icon: 'link' },
  { path: 'seasons', label: 'Seasons', icon: 'seasons' },
]

function Screen({ route }: { route: string[] }) {
  const [page = '', id, sub, subId] = route
  if (page === 'events' && sub === 'games') return <GamePage eventId={id} gameId={subId} />
  if (page === 'events' && id) return <EventPage id={id} key={id} />
  if (page === 'events') return <Events />
  if (page === 'stats') return <Stats />
  if (page === 'roster' && id) return <PlayerPage id={id} />
  if (page === 'roster') return <Roster />
  if (page === 'links') return <Links />
  if (page === 'seasons') return <Seasons />
  if (page === '' || page === 'coach') return <Home />
  return <Empty title="Page not found"><a className="btn" href="#/">Go to Home</a></Empty>
}

export function App() {
  const { season, archived, editor, setEditor, viewSeason, toast, theme, save } = useStore()
  const other = theme === 'winter' ? 'summer' : 'winter'
  const route = useRoute()
  const [askLogin, setAskLogin] = useState(false)
  const page = route[0] ?? ''

  // The hidden login: tap a tiger head (top left or on Home) three times quickly, or open #/coach.
  useEffect(() => {
    if (editor) return
    let taps: number[] = []
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.brand, .hero img')) return
      const now = Date.now()
      taps = [...taps.filter((t) => now - t < 1500), now]
      if (taps.length < 3) return
      taps = []
      setAskLogin(true)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [editor])
  useEffect(() => { if (page === 'coach' && !editor) setAskLogin(true) }, [page, editor])

  return (
    <>
      <header className="topbar" data-editor={editor}>
        <a className="brand" href="#/">
          <Logo width={62} />
          <span>OSC Flag Tigers</span>
        </a>
        <nav className="tabs glass" aria-label="Main">
          {TABS.map((t) => (
            <a key={t.path} href={`#/${t.path}`} aria-current={page === t.path || (page === 'coach' && !t.path) ? 'page' : undefined}>
              <Icon name={t.icon} /><span>{t.label}</span>
            </a>
          ))}
        </nav>
        {editor && (
          <div className="editbar">
            <button className="iconbtn" aria-label={`Switch to ${other} mode`} title={`Switch to ${other} mode`}
              onClick={() => void save(() => mustChange(db.from('settings').update({ theme: other }).eq('id', true).select('id')), (d) => ({ ...d, theme: other }))}>
              <Icon name={other === 'winter' ? 'snow' : 'sun'} />
            </button>
            <button className="btn small" onClick={async () => { await logout(); setEditor(false); toast('Edit mode is off.') }}>
              Exit edit mode
            </button>
          </div>
        )}
      </header>
      {archived && (
        <div className="archivebar glass">
          <span>Archive: <b>{season.name}</b></span>
          <button className="btn small" onClick={() => viewSeason(null)}>Back to current season</button>
        </div>
      )}
      <main key={route.join('/')}><Screen route={route} /></main>
      <VictoryWatch />
      {askLogin && (
        <LoginSheet
          onClose={() => { setAskLogin(false); if (page === 'coach') go('') }}
          onDone={() => { setEditor(true); toast('Edit mode is on.') }}
        />
      )}
    </>
  )
}

function LoginSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  return (
    <FormSheet
      title="Coach login" submit="Log in" disabled={!password} onClose={onClose}
      onSubmit={async () => {
        try {
          const res = await login(password)
          if (res === 'ok') { onDone(); return true }
          setError(res === 'wrong_password' ? 'That password is not correct.' : 'Too many attempts. Try again in 15 minutes.')
        } catch {
          setError('Login failed. Check your connection and try again.')
        }
        return false
      }}
    >
      <Field label="Password">
        <input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />
      </Field>
      {error && <p className="error" role="alert">{error}</p>}
    </FormSheet>
  )
}

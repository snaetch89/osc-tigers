import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { checkLogin, DbError, loadEvents, loadLinks, loadPlayers, loadSeasons, loadTheme } from './db'
import type { Player, Season, TeamEvent, TeamLink } from './model'
import { applyTheme, Logo } from './theme'
import type { Theme } from './theme'

interface Data { seasons: Season[]; season: Season; players: Player[]; events: TeamEvent[]; links: TeamLink[]; theme: Theme }
type Change = (d: Data) => Data

interface Store extends Data {
  /** Everyone who can appear in this season, including former players. */
  playerById: Map<string, Player>
  /** Roster to list: active players, or the saved roster of a closed season. */
  roster: Player[]
  editor: boolean
  setEditor: (v: boolean) => void
  /** Logged in and looking at the open season. */
  canEdit: boolean
  archived: boolean
  viewSeason: (id: string | null) => Promise<void>
  /** Shows `change` at once, runs `work`, then reloads. Resolves to false if it failed. */
  save: (work: () => Promise<unknown>, change?: Change) => Promise<boolean>
  toast: (message: string) => void
}

const Ctx = createContext<Store | null>(null)
export const useStore = () => useContext(Ctx)!

const POLL_MS = 20_000

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)
  const [editor, setEditor] = useState(false)
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null)

  const viewed = useRef<string | null>(null) // null: the open season
  const confirmed = useRef<Data | null>(null) // what the database is known to hold
  const pending = useRef(0)
  const version = useRef(0)
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const toast = useCallback((text: string) => setMessage({ text, key: Date.now() }), [])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => setMessage(null), 4500)
    return () => clearTimeout(t)
  }, [message])

  const reload = useCallback(async () => {
    const v = ++version.current
    const [seasons, players, links, theme] = await Promise.all([loadSeasons(), loadPlayers(), loadLinks(), loadTheme()])
    const season =
      seasons.find((s) => s.id === viewed.current) ?? seasons.find((s) => !s.closed_at) ?? seasons[0]
    const events = await loadEvents(season.id)
    // Something was changed or loaded in the meantime: this answer is outdated.
    if (v !== version.current || pending.current) return
    confirmed.current = { seasons, season, players, events, links, theme }
    setData(confirmed.current)
    setFailed(false)
  }, [])

  useEffect(() => {
    reload().catch(() => setFailed(true))
    checkLogin().then(setEditor).catch(() => {})
    const refresh = () => {
      if (document.visibilityState === 'visible' && !pending.current) reload().catch(() => {})
    }
    const timer = setInterval(refresh, POLL_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reload])

  const theme = data?.theme
  useEffect(() => { if (theme) applyTheme(theme) }, [theme])

  const viewSeason = useCallback(
    async (id: string | null) => {
      viewed.current = id
      await reload().catch(() => toast('Could not load that season. Check your connection.'))
    },
    [reload, toast],
  )

  const save = useCallback(
    (work: () => Promise<unknown>, change?: Change) => {
      pending.current++
      version.current++
      if (change) setData((d) => d && change(d))
      // One after the other, so quick taps arrive in order.
      const run = queue.current.then(async () => {
        let ok = true
        try {
          await work()
          if (change && confirmed.current) confirmed.current = change(confirmed.current)
        } catch (e) {
          ok = false
          if (e instanceof DbError && (e.code === '42501' || e.code === 'no_rows')) {
            const stillIn = await checkLogin().catch(() => true)
            setEditor(stillIn)
            toast(stillIn ? 'Someone else changed this in the meantime. Showing the latest version.' : 'Your login has expired. Please log in again.')
          } else if (e instanceof DbError && e.code === '23503') {
            toast('Not possible: this player already has stats that day. Remove the stats first.')
          } else {
            toast('Not saved. Check your connection and try again.')
          }
        }
        pending.current--
        if (!pending.current) {
          // Take back what was shown but never saved, even if reloading fails too.
          if (!ok) setData(confirmed.current)
          await reload().catch(() => {})
        }
        return ok
      })
      queue.current = run
      return run
    },
    [reload, toast],
  )

  const value = useMemo<Store | null>(() => {
    if (!data) return null
    const archived = data.season.closed_at !== null
    const snapshot = data.season.roster_snapshot
    const playerById = new Map(data.players.map((p) => [p.id, p]))
    if (archived) snapshot?.forEach((p) => playerById.set(p.id, p))
    return {
      ...data,
      playerById,
      roster: archived ? (snapshot ?? []) : data.players.filter((p) => p.active),
      editor, setEditor, canEdit: editor && !archived, archived, viewSeason, save, toast,
    }
  }, [data, editor, viewSeason, save, toast])

  if (!value)
    return (
      <div className="boot">
        <Logo alt="OSC Flag Tigers" width={220} />
        {failed && (
          <>
            <p>The team data could not be loaded.</p>
            <button className="btn primary" onClick={() => reload().catch(() => setFailed(true))}>
              Try again
            </button>
          </>
        )}
      </div>
    )
  return (
    <Ctx value={value}>
      {children}
      <div className="toast-area" role="status">
        {message && <div className="toast glass" key={message.key}>{message.text}</div>}
      </div>
    </Ctx>
  )
}

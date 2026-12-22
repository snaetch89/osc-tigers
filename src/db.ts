import { PostgrestClient } from '@supabase/postgrest-js'
import type { Player, Season, TeamEvent, TeamLink } from './model'
import type { Theme } from './theme'

// Both values are public by design. What visitors may do is decided by the
// row level security rules in supabase/migrations.
const URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://wombyjpyzdrcawegdplt.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_UJ0JVup7jgsI54IsSUGRvA_zgMbWBBJ'

const TOKEN = 'flag-tigers-edit-token'
export const hasToken = () => localStorage.getItem(TOKEN) !== null

export const db = new PostgrestClient(`${URL}/rest/v1`, {
  headers: { apikey: KEY },
  fetch: (input, init) => {
    const headers = new Headers(init?.headers)
    const token = localStorage.getItem(TOKEN)
    if (token) headers.set('x-edit-token', token)
    return fetch(input, { ...init, headers })
  },
})

export class DbError extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
  }
}

/** Awaits a query and throws instead of returning the error. */
export async function must<T>(q: PromiseLike<{ data: T; error: { message: string; code: string } | null }>): Promise<T> {
  const { data, error } = await q
  if (error) throw new DbError(error.message, error.code)
  return data
}

/**
 * For updates and deletes. Row level security does not raise there, it just
 * matches no rows, so an expired login has to be noticed by the empty answer.
 */
export async function mustChange(q: PromiseLike<{ data: unknown[] | null; error: { message: string; code: string } | null }>) {
  const rows = await must(q)
  if (!rows?.length) throw new DbError('nothing changed', 'no_rows')
}

export async function login(password: string): Promise<'ok' | 'wrong_password' | 'too_many_attempts'> {
  const res = (await must(db.rpc('editor_login', { password }))) as {
    token?: string
    error?: 'wrong_password' | 'too_many_attempts'
  }
  if (!res.token) return res.error ?? 'wrong_password'
  localStorage.setItem(TOKEN, res.token)
  return 'ok'
}

export async function checkLogin(): Promise<boolean> {
  if (!hasToken()) return false
  const valid = (await must(db.rpc('editor_check'))) as boolean
  if (!valid) localStorage.removeItem(TOKEN)
  return valid
}

export async function logout() {
  await db.rpc('editor_logout')
  localStorage.removeItem(TOKEN)
}

export const loadSeasons = async () =>
  (await must(db.from('seasons').select('*').order('created_at', { ascending: false }))) as Season[]

export const loadPlayers = async () => (await must(db.from('players').select('*'))) as Player[]

export const loadEvents = async (seasonId: string) =>
  (await must(
    db
      .from('events')
      .select('*, attendance(player_id), lineup_slots(slot, player_id), games(*, player_stats(*))')
      .eq('season_id', seasonId)
      .order('event_date')
      .order('start_time'),
  )) as unknown as TeamEvent[]

export const loadLinks = async () => (await must(db.from('links').select('id, title, url').order('created_at'))) as TeamLink[]

export const loadTheme = async () => ((await must(db.from('settings').select('theme').single())) as { theme: Theme }).theme

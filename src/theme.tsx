import { useSyncExternalStore } from 'react'
import { Sleigh } from './Sleigh'

export type Theme = 'summer' | 'winter'

// index.html sets data-theme before the first paint, from the last visit or the
// month. The value saved in the database takes over as soon as it is loaded.
const read = () => (document.documentElement.dataset.theme === 'winter' ? 'winter' : 'summer') as Theme
const listeners = new Set<() => void>()

export function applyTheme(theme: Theme) {
  localStorage.setItem('flag-tigers-theme', theme)
  if (read() === theme) return
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'winter' ? '#0b2348' : '#1b0b3b')
  listeners.forEach((l) => l())
}

export const useTheme = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, read)

export function Logo({ width, alt = '' }: { width: number; alt?: string }) {
  // The winter tiger wears a Santa hat, so its picture is taller.
  const [src, height] = useTheme() === 'winter' ? ['/logo-winter.png', 553] : ['/logo.png', 419]
  return <img src={src} alt={alt} width={width} height={Math.round((width * height) / 720)} />
}

export function Scene() {
  const winter = useTheme() === 'winter'
  return (
    <>
      <div className="scene" key={String(winter)} aria-hidden="true">
        <i className="sun" /><i className="sea" /><i className="palm left" /><i className="palm right" />
      </div>
      {winter && <Sleigh />}
      {winter && <div className="snow" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</div>}
    </>
  )
}

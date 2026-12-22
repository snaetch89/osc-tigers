import { useEffect, useRef, useState } from 'react'
import type { Game } from './model'
import { useStore } from './store'
import { Logo } from './theme'

const COLORS = {
  summer: ['#ff8a1f', '#ffd08c', '#ff6fae', '#5fe3e0', '#fff6ef'],
  winter: ['#ffffff', '#bfe6ff', '#5bb8f5', '#d9d0ff', '#e8f6ff'],
}
const SHOW_MS = 7000

/**
 * Celebrates when a game turns final as a win. It watches the data instead of
 * the button, so everybody who has the app open sees it, not only the coach.
 */
export function VictoryWatch() {
  const { events } = useStore()
  const known = useRef(new Map<string, boolean>())
  const [won, setWon] = useState<Game | null>(null)
  useEffect(() => {
    const games = events.flatMap((e) => e.games)
    const win = games.find((g) => known.current.get(g.id) === false && g.is_final && g.our_score! > g.opp_score!)
    known.current = new Map(games.map((g) => [g.id, g.is_final]))
    if (win) setWon(win)
  }, [events])
  return won && <Victory key={won.id} game={won} onClose={() => setWon(null)} />
}

function Victory({ game, onClose }: { game: Game; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
    const timer = setTimeout(() => close.current(), SHOW_MS)
    const stop = matchMedia('(prefers-reduced-motion: reduce)').matches ? () => {} : confetti(canvas.current!)
    return () => { clearTimeout(timer); stop() }
  }, [])

  return (
    <dialog ref={dialog} className="victory" aria-labelledby="victory-title" onCancel={(e) => { e.preventDefault(); onClose() }} onClick={onClose}>
      <i className="rays" aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
      <div className="victory-body">
        <Logo width={720} />
        <h2 id="victory-title">Tigers win</h2>
        <p className="victory-score">{game.our_score}:{game.opp_score}</p>
        <p>vs {game.opponent}</p>
        <button className="btn primary">Continue</button>
      </div>
    </dialog>
  )
}

/** Two bursts from the lower corners plus rain from above. Returns a stop function. */
function confetti(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const ratio = Math.min(devicePixelRatio, 2)
  const w = innerWidth
  const h = innerHeight
  canvas.width = w * ratio
  canvas.height = h * ratio
  ctx.scale(ratio, ratio)

  const colors = COLORS[document.documentElement.dataset.theme === 'winter' ? 'winter' : 'summer']
  const rand = (a: number, b: number) => a + Math.random() * (b - a)
  const lift = Math.sqrt(2 * 900 * h) // just enough to reach the top edge
  const pieces = Array.from({ length: 220 }, (_, i) => {
    const burst = i < 130
    const left = i % 2 === 0
    return {
      x: burst ? (left ? -10 : w + 10) : rand(0, w),
      y: burst ? h * 0.92 : rand(-h * 1.2, -20),
      vx: burst ? rand(0.15, 1) * Math.min(w, 900) * (left ? 1 : -1) : rand(-30, 30),
      vy: burst ? -lift * rand(0.55, 1) : rand(90, 190),
      delay: burst ? rand(0.25, 0.6) : 0.9,
      size: rand(7, 13), spin: rand(-7, 7), turn: rand(0, 6), color: colors[i % colors.length],
    }
  })

  let frame = 0
  let last = performance.now()
  const start = last
  const draw = (now: number) => {
    const dt = Math.min(0.04, (now - last) / 1000)
    last = now
    ctx.clearRect(0, 0, w, h)
    let alive = false
    for (const p of pieces) {
      if ((now - start) / 1000 < p.delay) { alive = true; continue }
      p.vy = Math.min(p.vy + 900 * dt, p.vy < 0 ? Infinity : 210)
      p.vx *= 1 - 0.9 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.turn += p.spin * dt
      if (p.y > h + 20) continue
      alive = true
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.turn)
      ctx.scale(1, Math.cos(p.turn * 1.7)) // flutter
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
      ctx.restore()
    }
    if (alive) frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
  return () => cancelAnimationFrame(frame)
}

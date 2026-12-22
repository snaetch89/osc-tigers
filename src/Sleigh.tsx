import { useState } from 'react'

const BALL = 'M-62 2C-46 -26 -24 -38 2 -38C30 -38 50 -24 62 0C50 26 30 38 2 38C-24 38 -46 28 -62 2Z'
const ANTLERS = 'M-22 -34C-26 -52 -36 -58 -48 -60M-28 -48C-26 -60 -28 -68 -34 -76M-4 -38C-2 -56 6 -62 18 -66M2 -53C0 -64 2 -72 8 -80'
const LEGS = { front: 'M-26 30L-44 54L-62 56', back: 'M34 28L54 46L72 42', front2: 'M-12 34L-20 60L-38 68', back2: 'M20 34L34 58L52 60' }

/** A football pulling the sleigh. It faces left, like the tiger. */
function Reindeer({ x, y, lead }: { x: number; y: number; lead?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="reindeer">
        <g fill="none" stroke="#fff" strokeWidth="17"><path d={BALL} /><path d={ANTLERS} /></g>
        <g fill="none" stroke="#242428" strokeWidth="8">
          <g className="legs-a"><path d={LEGS.front2} /><path d={LEGS.back2} /></g>
          <g className="legs-b"><path d={LEGS.front} /><path d={LEGS.back} /></g>
        </g>
        <path d={ANTLERS} fill="none" stroke="#242428" strokeWidth="10" />
        <path d={ANTLERS} fill="none" stroke="#e8b878" strokeWidth="5" />
        <path d={BALL} fill="#a4511f" stroke="#242428" strokeWidth="6" />
        <path d="M-50 8C-30 28 30 34 54 6C40 24 24 32 2 32C-22 32 -40 24 -50 8Z" fill="#7c3510" />
        <path d="M-10 -36Q-20 0 -8 36L2 36Q-9 0 1 -37ZM36 -28Q46 0 36 28L44 22Q54 0 44 -22Z" fill="#fff" />
        <path d="M8 -18H36M13 -25V-11M22 -25V-11M31 -25V-11" stroke="#fff" strokeWidth="4" fill="none" />
        <circle cx="-32" cy="-9" r="8" fill="#fff" /><circle cx="-34" cy="-8" r="4.5" fill="#242428" />
        <circle cx="-61" cy="1" r="10" fill={lead ? '#ff2638' : '#242428'} stroke="#242428" strokeWidth="3" />
        {lead && <circle cx="-64" cy="-3" r="3" fill="#fff" />}
      </g>
    </g>
  )
}

/** Winter welcome: flies across the page once, then it is gone. */
export function Sleigh() {
  const [done, setDone] = useState(false)
  if (done) return null
  return (
    <div className="sleigh" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setDone(true) }}>
      <svg viewBox="0 0 1060 330" strokeLinecap="round" strokeLinejoin="round">
        <path className="trail" d="M1050 236H1000M1056 262H968M1048 288H1012" stroke="#fff" strokeWidth="6" />
        <path d="M84 130Q160 160 232 122T382 122T532 122Q640 170 752 236" fill="none" stroke="#242428" strokeWidth="9" />
        <path d="M84 130Q160 160 232 122T382 122T532 122Q640 170 752 236" fill="none" stroke="#e23040" strokeWidth="4" />
        <image href="/logo-winter.png" x="690" y="22" width="320" height="246" />
        {([['#fff', 24], ['#242428', 17], ['#f3b73e', 9]] as const).map(([color, width]) => (
          <path key={color} d="M770 256V288M930 246V288M1000 288H740C700 288 690 262 700 248C708 238 724 242 722 256" fill="none" stroke={color} strokeWidth={width} />
        ))}
        <Reindeer x={530} y={122} />
        <Reindeer x={380} y={122} />
        <Reindeer x={230} y={122} />
        <Reindeer x={80} y={122} lead />
      </svg>
    </div>
  )
}

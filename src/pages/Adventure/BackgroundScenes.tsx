/** Dibujos de los fondos premiados: van pegados abajo, detrás de las tarjetas. */

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-2.5" y="0" width="5" height="16" rx="2" fill="#6B4426" />
      <circle cx="0" cy="-8" r="17" fill="#3F7A3A" />
      <circle cx="-9" cy="-3" r="10" fill="#4E9A4A" />
      <circle cx="9" cy="-4" r="10" fill="#4E9A4A" />
      {[[-6, -12], [7, -9], [0, -2], [-11, 0], [12, 1]].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="3.2" fill="#F08A1C" stroke="#C86A0A" strokeWidth="0.6" />
      ))}
    </g>
  )
}

function Barraca({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-26" y="-16" width="52" height="30" fill="#F6EEDC" stroke="#CDBE9B" strokeWidth="1" />
      <rect x="-6" y="-2" width="12" height="16" rx="1.5" fill="#7A4B2A" />
      <path d="M-34 -14 L0 -58 L34 -14 Z" fill="#C9A24A" stroke="#8C6B22" strokeWidth="1.2" />
      {[-22, -12, -2, 8, 18].map((dx) => <path key={dx} d={`M${dx} -17 L${dx * 0.3} -50`} stroke="#8C6B22" strokeWidth="0.9" opacity="0.55" />)}
      <path d="M0 -58 L0 -66 M-3 -64 L3 -64" stroke="#8C6B22" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  )
}

function Orchard() {
  const furrows = [-190, -120, -60, 0, 60, 120, 190]
  return (
    <svg viewBox="0 0 400 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 h-[60%] w-full">
      <path d="M0 150 Q70 100 140 135 T290 120 T400 140 V420 H0 Z" fill="#B6C48A" />
      <path d="M0 175 Q90 140 190 170 T400 165 V420 H0 Z" fill="#9DB26F" />
      <path d="M0 215 H400 V420 H0 Z" fill="#B58A5E" />
      {furrows.map((dx) => (
        <g key={dx}>
          <path d={`M${200 + dx * 0.08} 218 L${200 + dx * 1.35} 420`} stroke="#7A5232" strokeWidth={5 + Math.abs(dx) * 0.012} strokeLinecap="round" opacity="0.75" />
          {[0.15, 0.35, 0.58, 0.82].map((t) => {
            const x = 200 + dx * (0.08 + 1.27 * t)
            const y = 218 + 202 * t
            const k = 0.6 + t * 1.2
            return (
              <g key={t} transform={`translate(${x + (dx < 0 ? 9 : -9) * k} ${y}) scale(${k})`}>
                <path d="M0 0 q-4 -7 -7 -7 M0 0 q0 -9 0 -10 M0 0 q4 -7 7 -7" stroke="#3F7A3A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              </g>
            )
          })}
        </g>
      ))}
      <path d="M-10 262 C90 246 150 282 250 266 S380 252 410 262" fill="none" stroke="#7FC3D6" strokeWidth="9" strokeLinecap="round" opacity="0.9" />
      <path d="M-10 262 C90 246 150 282 250 266 S380 252 410 262" fill="none" stroke="#DFF3F8" strokeWidth="2" strokeLinecap="round" strokeDasharray="14 18" />
      <Barraca x={72} y={190} />
      <Tree x={318} y={182} s={0.9} />
      <Tree x={366} y={196} s={0.75} />
      <Tree x={160} y={178} s={0.6} />
    </svg>
  )
}

function Albufera() {
  return (
    <svg viewBox="0 0 400 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className="pointer-events-none fixed inset-x-0 bottom-0 h-[60%] w-full">
      <circle cx="270" cy="190" r="46" fill="#FFF1C9" opacity="0.9" />
      <circle cx="270" cy="190" r="30" fill="#FFD77A" />
      <path d="M0 215 H400 V420 H0 Z" fill="#E7A99A" />
      <path d="M0 232 H400 V420 H0 Z" fill="#D58BA0" opacity="0.8" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${250 - i * 14} ${222 + i * 14} H${290 + i * 14}`} stroke="#FFE7B0" strokeWidth="3" strokeLinecap="round" opacity={0.8 - i * 0.12} />)}
      <g transform="translate(90 258)">
        <path d="M-34 0 H34 L24 12 H-24 Z" fill="#6B4426" />
        <path d="M0 0 V-46" stroke="#4B2F18" strokeWidth="2" />
        <path d="M2 -44 L30 -6 H2 Z" fill="#FFF6E4" stroke="#E3D3B1" strokeWidth="1" />
        <path d="M-2 -38 L-22 -6 H-2 Z" fill="#FBE2C8" stroke="#E3D3B1" strokeWidth="1" />
      </g>
      {[20, 34, 48, 352, 368, 382].map((x, i) => (
        <g key={x} transform={`translate(${x} ${300 + (i % 3) * 10})`} stroke="#5E7B3A" strokeLinecap="round">
          <path d="M0 0 V-52" strokeWidth="2.4" />
          <path d="M0 -20 q-10 -10 -16 -12 M0 -30 q10 -10 16 -12" strokeWidth="2" fill="none" />
          <ellipse cx="0" cy="-58" rx="3.4" ry="9" fill="#8A5A34" stroke="none" />
        </g>
      ))}
    </svg>
  )
}

/** Dibujo del fondo aplicado, o nada si el fondo no tiene escena. */
export function BackgroundScene({ background }: { background?: string | null }) {
  if (background === 'huerta-valenciana') return <Orchard />
  if (background === 'atardecer-en-la-albufera') return <Albufera />
  return null
}

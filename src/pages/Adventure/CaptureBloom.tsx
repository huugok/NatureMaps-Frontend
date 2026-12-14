import { Flower2 } from 'lucide-react'

const COLORS = ['#F59AB3', '#F7D36B', '#8CCB6E', '#FFFFFF', '#B59BE0', '#F2B66D']
const PETALS = 26

/** Cada pétalo sale en una dirección y con un retraso propios; sin azar, para que el dibujo sea estable. */
const petals = Array.from({ length: PETALS }, (_, i) => {
  const angle = (i / PETALS) * Math.PI * 2 + (i % 3) * 0.21
  const reach = 90 + ((i * 37) % 70)
  return {
    color: COLORS[i % COLORS.length],
    dx: Math.round(Math.cos(angle) * reach),
    dy: Math.round(Math.sin(angle) * reach) - 30,
    rot: ((i * 53) % 360) - 180,
    delay: ((i * 29) % 40) / 100,
    size: 8 + ((i * 7) % 7),
  }
})

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Estallido de pétalos y flor que brota detrás de la carta al registrar una planta. */
export function CaptureBloom() {
  if (reducedMotion()) return null
  return (
    <div aria-hidden="true" data-testid="capture-bloom" className="capture-bloom">
      <Flower2 size={72} strokeWidth={1.5} className="capture-bloom-spirit" />
      {petals.map((p, i) => (
        <span
          key={i}
          className="capture-bloom-petal"
          style={{
            background: p.color,
            width: p.size,
            height: p.size * 1.5,
            animationDelay: `${p.delay}s`,
            ['--dx' as string]: `${p.dx}px`,
            ['--dy' as string]: `${p.dy}px`,
            ['--rot' as string]: `${p.rot}deg`,
          }}
        />
      ))}
    </div>
  )
}

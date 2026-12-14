// Música del modo aventura sintetizada con Web Audio: sin archivos de audio, así no pesa
// en la descarga ni hay licencias de por medio. Cada melodía es una lista de notas
// (semitonos desde La 440 y duración en tiempos).

type Note = [semitone: number | null, beats: number]

const MELODIES: Record<string, { tempo: number; wave: OscillatorType; notes: Note[] }> = {
  // Tema de entrada: alegre y con ganas de salir a explorar.
  intro: {
    tempo: 132, wave: 'triangle',
    notes: [[3, 1], [7, 1], [10, 1], [15, 2], [14, 1], [10, 1], [12, 2], [7, 2], [8, 1], [12, 1], [15, 1], [19, 2], [17, 1], [15, 1], [14, 4]],
  },
  'paseo-por-el-turia': {
    tempo: 96, wave: 'sine',
    notes: [[0, 1], [4, 1], [7, 2], [5, 1], [4, 1], [2, 2], [4, 1], [7, 1], [9, 2], [7, 4]],
  },
  'amanecer-con-pajaros': {
    tempo: 150, wave: 'sine',
    notes: [[12, 0.5], [19, 0.5], [24, 1], [null, 0.5], [19, 0.5], [24, 0.5], [28, 1], [null, 1], [26, 0.5], [24, 0.5], [21, 1], [19, 2]],
  },
}

/** Melodías que en realidad son un ambiente de pájaros cantando, no una tonada. */
const BIRDSONG = new Set(['amanecer-con-pajaros'])
const BIRDSONG_SECONDS = 10

/** Un trino: tono que sube o baja de f0 a f1 Hz (con un poco de variación para que no suene a máquina). */
function chirp(ctx: AudioContext, out: AudioNode, time: number, f0: number, f1: number, duration: number, level = 0.9, vibrato = 0) {
  const jitter = 1 + (Math.random() - 0.5) * 0.06
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(f0 * jitter, time)
  osc.frequency.exponentialRampToValueAtTime(f1 * jitter, time + duration)
  if (vibrato > 0) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = 26
    depth.gain.value = vibrato
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(time)
    lfo.stop(time + duration + 0.02)
  }
  gain.gain.setValueAtTime(0, time)
  gain.gain.linearRampToValueAtTime(level, time + Math.min(0.012, duration / 3))
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration)
  osc.connect(gain).connect(out)
  osc.start(time)
  osc.stop(time + duration + 0.03)
}

/** Amanecer: un trino rápido, un silbido, un gorjeo y un cuco lejano, cada uno de un pájaro distinto. */
function scheduleBirdsong(ctx: AudioContext, out: AudioNode, start: number) {
  const trill = (t: number, n: number, base: number) => {
    for (let i = 0; i < n; i += 1) chirp(ctx, out, start + t + i * 0.095, base, base * 1.5, 0.07, 0.8)
  }
  const whistle = (t: number) => {
    chirp(ctx, out, start + t, 2700, 3600, 0.24, 0.9, 40)
    chirp(ctx, out, start + t + 0.34, 3700, 2400, 0.3, 0.9, 40)
  }
  const twitter = (t: number) => {
    for (let i = 0; i < 5; i += 1) {
      chirp(ctx, out, start + t + i * 0.13, 4200, 5300, 0.055, 0.7)
      chirp(ctx, out, start + t + i * 0.13 + 0.06, 5300, 3800, 0.055, 0.7)
    }
  }
  const cuckoo = (t: number) => {
    chirp(ctx, out, start + t, 760, 640, 0.2, 0.7)
    chirp(ctx, out, start + t + 0.32, 640, 520, 0.28, 0.7)
  }
  trill(0.3, 6, 3200)
  whistle(1.7)
  twitter(3.5)
  trill(5.2, 8, 3600)
  cuckoo(6.7)
  whistle(8.1)
  twitter(8.9)
}

export function hasMelody(id: string): boolean {
  return id in MELODIES
}

type AudioContextClass = typeof AudioContext

function audioContextClass(): AudioContextClass | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: AudioContextClass; webkitAudioContext?: AudioContextClass }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

// Un único AudioContext para los efectos de sonido (recompensa, lanzar semilla, pasos). En el móvil un contexto
// creado fuera de un toque (por ejemplo al llegar la respuesta del servidor) nace en pausa y no suena: este se
// crea y se reanuda con el primer toque o tecla de la jugadora y se reutiliza después.
let sharedCtx: AudioContext | null = null
let unlockHooked = false

function effectsContext(): AudioContext | null {
  const Context = audioContextClass()
  if (!Context) return null
  if (!sharedCtx || sharedCtx.state === 'closed') sharedCtx = new Context()
  if (sharedCtx.state === 'suspended') void sharedCtx.resume().catch(() => {})
  return sharedCtx
}

function hookAudioUnlock() {
  if (unlockHooked || typeof window === 'undefined') return
  unlockHooked = true
  const unlock = () => { effectsContext() }
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(type, unlock, { passive: true })
}
hookAudioUnlock()

export interface Player {
  stop: () => void
}

/**
 * Toca una melodía (en bucle si `loop`). Hay que llamarla desde un toque del usuario:
 * los navegadores no dejan sonar audio sin una interacción antes.
 */
export function playMelody(id: string, { loop = false, volume = 0.12 } = {}): Player {
  const Context = audioContextClass()
  const melody = MELODIES[id]
  if (!Context || !melody) return { stop: () => {} }
  const ctx = new Context()
  // Si el navegador lo crea en pausa (aún no ha habido un toque), arranca con el primero.
  if (ctx.state === 'suspended') {
    const resume = () => { void ctx.resume() }
    window.addEventListener('pointerdown', resume, { once: true })
  }
  const master = ctx.createGain()
  master.gain.value = BIRDSONG.has(id) ? volume * 1.6 : volume
  master.connect(ctx.destination)
  const beat = 60 / melody.tempo
  const birds = BIRDSONG.has(id)
  const length = birds ? BIRDSONG_SECONDS : melody.notes.reduce((sum, [, beats]) => sum + beats, 0) * beat
  let stopped = false
  let timer: number | undefined

  const schedule = (start: number) => {
    if (birds) scheduleBirdsong(ctx, master, start)
    let time = start
    for (const [semitone, beats] of birds ? [] : melody.notes) {
      const duration = beats * beat
      if (semitone !== null) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = melody.wave
        osc.frequency.value = 440 * 2 ** (semitone / 12)
        gain.gain.setValueAtTime(0, time)
        gain.gain.linearRampToValueAtTime(1, time + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.001, time + duration * 0.95)
        osc.connect(gain).connect(master)
        osc.start(time)
        osc.stop(time + duration)
      }
      time += duration
    }
    if (loop && !stopped) {
      timer = window.setTimeout(() => schedule(start + length), Math.max(0, (start + length - ctx.currentTime - 0.3) * 1000))
    }
  }
  schedule(ctx.currentTime + 0.05)
  if (!loop) timer = window.setTimeout(() => void ctx.close(), (length + 0.5) * 1000)

  return {
    stop: () => {
      stopped = true
      if (timer !== undefined) window.clearTimeout(timer)
      void ctx.close()
    },
  }
}

// Música de fondo del modo aventura: la melodía aplicada como premio suena en bucle mientras
// se está en el modo (Inicio, Misiones, Logros, Colección…) y se para al salir. Es un único
// reproductor compartido, así que pasar de una pantalla a otra no la corta ni la duplica.

/** Clave de localStorage: «off» si la jugadora ha pausado la música de fondo. */
export const MUSIC_PREF_KEY = 'naturemaps:adv-music'

let background: { id: string; player: Player } | null = null
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

export function musicEnabled(): boolean {
  try { return localStorage.getItem(MUSIC_PREF_KEY) !== 'off' } catch { return true }
}

export function setMusicEnabled(on: boolean) {
  try {
    if (on) localStorage.removeItem(MUSIC_PREF_KEY)
    else localStorage.setItem(MUSIC_PREF_KEY, 'off')
  } catch { /* modo privado */ }
}

/** Empieza (o cambia) la melodía de fondo en bucle; no hace nada si ya suena la misma. */
export function startBackgroundMusic(id: string) {
  if (background?.id === id) return
  background?.player.stop()
  background = hasMelody(id) ? { id, player: playMelody(id, { loop: true }) } : null
  notify()
}

export function stopBackgroundMusic() {
  if (!background) return
  background.player.stop()
  background = null
  notify()
}

/** Id de la melodía que suena de fondo, o null. */
export function backgroundMusic(): string | null {
  return background?.id ?? null
}

/** Para useSyncExternalStore: avisa cuando la música de fondo empieza o se para. */
export function subscribeBackgroundMusic(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Sonido de recompensa al recoger una misión: arpegio ascendente brillante (Do-Mi-Sol-Do) con
 * un destello agudo al final. Corto y sin bucle; suena aunque la música de fondo esté en pausa.
 */
export function playRewardSound(volume = 0.16) {
  const ctx = effectsContext()
  if (!ctx) return
  const master = ctx.createGain()
  master.gain.value = volume
  master.connect(ctx.destination)
  const start = ctx.currentTime + 0.02
  const notes: [semitone: number, at: number, length: number, wave: OscillatorType][] = [
    [3, 0, 0.18, 'triangle'], [7, 0.08, 0.18, 'triangle'], [10, 0.16, 0.2, 'triangle'],
    [15, 0.24, 0.5, 'triangle'], [27, 0.3, 0.45, 'sine'], [31, 0.36, 0.4, 'sine'],
  ]
  for (const [semitone, at, length, wave] of notes) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = wave
    osc.frequency.value = 440 * 2 ** (semitone / 12)
    gain.gain.setValueAtTime(0, start + at)
    gain.gain.linearRampToValueAtTime(wave === 'sine' ? 0.5 : 1, start + at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.001, start + at + length)
    osc.connect(gain).connect(master)
    osc.start(start + at)
    osc.stop(start + at + length + 0.05)
  }
}

/**
 * Sonido de logro conseguido: fanfarria corta («ta-ta-ta-TAAA») con un acorde final y destellos.
 * `delay` en segundos permite que no pise el sonido de recoger una misión o de una captura.
 */
export function playAchievementSound(delay = 0, volume = 0.14) {
  const ctx = effectsContext()
  if (!ctx) return
  const master = ctx.createGain()
  master.gain.value = volume
  master.connect(ctx.destination)
  const start = ctx.currentTime + 0.02 + delay
  const notes: [semitone: number, at: number, length: number, wave: OscillatorType][] = [
    [-2, 0, 0.12, 'square'], [-2, 0.14, 0.12, 'square'], [-2, 0.28, 0.12, 'square'],
    [3, 0.42, 0.9, 'square'], [7, 0.42, 0.9, 'triangle'], [10, 0.42, 0.9, 'triangle'],
    [22, 0.55, 0.3, 'sine'], [27, 0.68, 0.3, 'sine'], [31, 0.81, 0.45, 'sine'],
  ]
  for (const [semitone, at, length, wave] of notes) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = wave
    osc.frequency.value = 440 * 2 ** (semitone / 12)
    gain.gain.setValueAtTime(0, start + at)
    gain.gain.linearRampToValueAtTime(wave === 'square' ? 0.35 : 0.7, start + at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, start + at + length)
    osc.connect(gain).connect(master)
    osc.start(start + at)
    osc.stop(start + at + length + 0.05)
  }
}

/**
 * Destellos suaves que acompañan la pantalla de un logro mientras sigue abierta: tras la fanfarria
 * (`after` segundos) repite un arpegio brillante y bajito cada par de segundos hasta que se llama
 * a la función que devuelve (al cerrar la pantalla). Suena aunque la música de fondo esté en pausa.
 */
export function startAchievementShimmer(after = 2.4, every = 2.2, volume = 0.06): () => void {
  const ctx = effectsContext()
  if (!ctx) return () => {}
  const master = ctx.createGain()
  master.gain.value = volume
  master.connect(ctx.destination)
  const sparkle = () => {
    const start = ctx.currentTime + 0.02
    ;[[22, 0], [26, 0.14], [29, 0.28], [34, 0.42]].forEach(([semitone, at]) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 440 * 2 ** (semitone / 12)
      gain.gain.setValueAtTime(0, start + at)
      gain.gain.linearRampToValueAtTime(1, start + at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, start + at + 0.7)
      osc.connect(gain).connect(master)
      osc.start(start + at)
      osc.stop(start + at + 0.75)
    })
  }
  let interval: number | undefined
  const first = window.setTimeout(() => {
    sparkle()
    interval = window.setInterval(sparkle, every * 1000)
  }, after * 1000)
  return () => {
    window.clearTimeout(first)
    window.clearInterval(interval)
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
  }
}

/**
 * Sonido al lanzar una semilla: un «fiu» (ruido filtrado que sube de tono) y, al caer, un «plin» brillante.
 * Corto; suena aunque la música de fondo esté en pausa.
 */
export function playThrowSound(volume = 0.18) {
  const ctx = effectsContext()
  if (!ctx) return
  const master = ctx.createGain()
  master.gain.value = volume
  master.connect(ctx.destination)
  const start = ctx.currentTime + 0.01
  const length = 0.32
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 3
  filter.frequency.setValueAtTime(500, start)
  filter.frequency.exponentialRampToValueAtTime(2800, start + length)
  const whoosh = ctx.createGain()
  whoosh.gain.setValueAtTime(0.001, start)
  whoosh.gain.linearRampToValueAtTime(0.9, start + 0.12)
  whoosh.gain.exponentialRampToValueAtTime(0.001, start + length)
  noise.connect(filter).connect(whoosh).connect(master)
  noise.start(start)
  for (const [semitone, at] of [[19, 0.3], [26, 0.36]] as const) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = 440 * 2 ** (semitone / 12)
    gain.gain.setValueAtTime(0, start + at)
    gain.gain.linearRampToValueAtTime(0.6, start + at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, start + at + 0.25)
    osc.connect(gain).connect(master)
    osc.start(start + at)
    osc.stop(start + at + 0.3)
  }
}

let leftFoot = true
/**
 * Pisada suave: un golpe grave seco y un roce corto de ruido; alterna un poco el tono entre pie izquierdo y derecho.
 * Se usa en los pasos de la ruta virtual y servirá igual para los pasos reales.
 */
export function playStepSound(volume = 0.22) {
  const ctx = effectsContext()
  if (!ctx) return
  const master = ctx.createGain()
  master.gain.value = volume
  master.connect(ctx.destination)
  const start = ctx.currentTime + 0.005
  leftFoot = !leftFoot
  const thump = ctx.createOscillator()
  const thumpGain = ctx.createGain()
  thump.type = 'sine'
  thump.frequency.setValueAtTime(leftFoot ? 120 : 105, start)
  thump.frequency.exponentialRampToValueAtTime(50, start + 0.1)
  thumpGain.gain.setValueAtTime(0.9, start)
  thumpGain.gain.exponentialRampToValueAtTime(0.001, start + 0.14)
  thump.connect(thumpGain).connect(master)
  thump.start(start)
  thump.stop(start + 0.16)
  const length = 0.09
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const scuff = ctx.createBufferSource()
  scuff.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = leftFoot ? 900 : 750
  const scuffGain = ctx.createGain()
  scuffGain.gain.setValueAtTime(0.5, start)
  scuffGain.gain.exponentialRampToValueAtTime(0.001, start + length)
  scuff.connect(filter).connect(scuffGain).connect(master)
  scuff.start(start)
}

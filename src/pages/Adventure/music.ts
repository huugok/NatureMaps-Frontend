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

export function hasMelody(id: string): boolean {
  return id in MELODIES
}

type AudioContextClass = typeof AudioContext

function audioContextClass(): AudioContextClass | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: AudioContextClass; webkitAudioContext?: AudioContextClass }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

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
  const master = ctx.createGain()
  master.gain.value = volume
  master.connect(ctx.destination)
  const beat = 60 / melody.tempo
  const length = melody.notes.reduce((sum, [, beats]) => sum + beats, 0) * beat
  let stopped = false
  let timer: number | undefined

  const schedule = (start: number) => {
    let time = start
    for (const [semitone, beats] of melody.notes) {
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

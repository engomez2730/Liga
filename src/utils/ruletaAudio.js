// Audio synthesizer for Ruleta using Web Audio API
// No external assets required — 100% reliable in any browser environment

let audioCtx = null

function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined') {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (AudioContextClass) {
      audioCtx = new AudioContextClass()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function playTick(pitchMultiplier = 1, volume = 0.15) {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'triangle'
    const baseFreq = 540 * pitchMultiplier
    osc.frequency.setValueAtTime(baseFreq, now)
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.035)

    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + 0.035)
  } catch (e) {
    // Ignore audio permission errors
  }
}

export function playFanfare(volume = 0.22) {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime

    // Musical fanfare notes: C5, E5, G5, C6 with celebratory arpeggio
    const notes = [
      { freq: 523.25, dur: 0.14, time: 0.00 }, // C5
      { freq: 659.25, dur: 0.14, time: 0.13 }, // E5
      { freq: 783.99, dur: 0.18, time: 0.26 }, // G5
      { freq: 1046.50, dur: 0.45, time: 0.42 }, // C6
      { freq: 1318.51, dur: 0.60, time: 0.58 }, // E6
    ]

    notes.forEach(({ freq, dur, time }) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = now + time

      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, start)

      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(volume, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(start)
      osc.stop(start + dur)
    })
  } catch (e) {
    // Ignore errors
  }
}

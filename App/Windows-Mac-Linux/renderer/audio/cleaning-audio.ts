import { CLEANING_DURATION_MS } from '../../shared/constants'
import { buildCleaningSchedule, getMixConfig } from '../../shared/audio-schedule'

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class CleaningAudioEngine {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private sources: AudioScheduledSourceNode[] = []
  private nodes: AudioNode[] = []

  prepare(): void {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'playback' })
    }
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => {})
    }
  }

  async play(speakerCount: number): Promise<void> {
    this.prepare()
    const context = this.context
    if (!context) throw new Error('音频引擎不可用')
    this.clearGraph()
    if (context.state !== 'running') {
      try { await context.resume() } catch {}
    }
    const duration = CLEANING_DURATION_MS / 1000
    const schedule = buildCleaningSchedule(CLEANING_DURATION_MS)
    const mix = getMixConfig(speakerCount)
    const master = context.createGain()
    const compressor = context.createDynamicsCompressor()
    master.gain.value = 0
    compressor.threshold.value = -18
    compressor.knee.value = 12
    compressor.ratio.value = 8
    compressor.attack.value = 0.004
    compressor.release.value = 0.12
    master.connect(compressor)
    compressor.connect(context.destination)
    this.master = master
    this.nodes.push(master, compressor)
    const startAt = context.currentTime + 0.03
    master.gain.setValueAtTime(0, startAt)
    master.gain.linearRampToValueAtTime(mix.master, startAt + 0.18)
    master.gain.setValueAtTime(mix.master, startAt + duration - 0.24)
    master.gain.linearRampToValueAtTime(0, startAt + duration)
    const frequencies = new Float32Array(schedule.points.map((point) => point.frequency))
    const amplitudes = new Float32Array(schedule.points.map((point) => point.amplitude))
    mix.lanes.forEach((lane, laneIndex) => {
      const oscillator = context.createOscillator()
      const offset = Math.PI * 2 * lane.phase
      const real = new Float32Array([0, Math.sin(offset)])
      const imag = new Float32Array([0, Math.cos(offset)])
      oscillator.setPeriodicWave(context.createPeriodicWave(real, imag, { disableNormalization: true }))
      const laneGain = context.createGain()
      const laneAmplitudes = new Float32Array(amplitudes.length)
      for (let index = 0; index < amplitudes.length; index += 1) laneAmplitudes[index] = amplitudes[index] * lane.weight
      oscillator.frequency.setValueCurveAtTime(frequencies, startAt, duration)
      laneGain.gain.setValueCurveAtTime(laneAmplitudes, startAt, duration)
      const panner = context.createStereoPanner()
      panner.pan.value = lane.pan
      oscillator.connect(laneGain)
      laneGain.connect(panner)
      panner.connect(master)
      oscillator.start(startAt)
      oscillator.stop(startAt + duration + 0.04)
      this.sources.push(oscillator)
      this.nodes.push(oscillator, laneGain, panner)
      void laneIndex
    })
  }

  async stop(): Promise<void> {
    const context = this.context
    const master = this.master
    this.master = null
    if (context && master) {
      try {
        const now = context.currentTime
        master.gain.cancelScheduledValues(now)
        master.gain.setValueAtTime(master.gain.value, now)
        master.gain.linearRampToValueAtTime(0, now + 0.04)
      } catch {}
      await delay(55)
    }
    this.clearGraph()
  }

  stopImmediately(): void {
    this.clearGraph()
    if (this.context && this.context.state === 'running') {
      void this.context.suspend().catch(() => {})
    }
  }

  private clearGraph(): void {
    for (const source of this.sources) {
      try { source.stop() } catch {}
      try { source.disconnect() } catch {}
    }
    for (const node of this.nodes) {
      try { node.disconnect() } catch {}
    }
    this.sources = []
    this.nodes = []
    this.master = null
  }

  async dispose(): Promise<void> {
    this.clearGraph()
    const context = this.context
    this.context = null
    if (context) {
      try { await context.close() } catch {}
    }
  }
}

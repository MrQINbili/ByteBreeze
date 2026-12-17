import { CLEANING_DURATION_MS } from './constants'

export interface AudioPoint {
  t: number
  frequency: number
  amplitude: number
}

export interface LaneConfig {
  pan: number
  phase: number
  weight: number
}

export interface MixConfig {
  lanes: LaneConfig[]
  master: number
}

export interface CleaningSchedule {
  durationSeconds: number
  points: AudioPoint[]
  sampleRate: number
}

export const SCHEDULE_SAMPLE_RATE = 100
export const MIN_CLEANING_HZ = 60
export const MAX_CLEANING_HZ = 180

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value)
}

export function cleaningFrequency(t: number): number {
  if (t < 4.5) {
    const k = smoothstep(Math.max(0, t) / 4.5)
    return 68 + 24 * k
  }
  if (t < 9.5) {
    const k = smoothstep((t - 4.5) / 5)
    return 92 + 71 * k
  }
  const tail = Math.min(1, (t - 9.5) / 5.5)
  return 163 + 5 * Math.sin(t * 2.1) * (1 - tail * 0.3)
}

export function pulseRate(t: number): number {
  if (t < 5) return 4.6
  if (t < 10) return 5.4
  return 6.2
}

export function pulseEnvelope(t: number): number {
  const duration = CLEANING_DURATION_MS / 1000
  if (t <= 0 || t >= duration) return 0
  const fadeIn = Math.min(1, t / 0.3)
  const fadeOut = Math.min(1, (duration - t) / 0.24)
  const cycle = (t * pulseRate(t)) % 1
  const pulse = Math.pow(Math.max(0, Math.sin(Math.PI * cycle)), 0.8)
  return 0.1 + 0.9 * pulse * fadeIn * fadeOut
}

export function buildCleaningSchedule(durationMs: number = CLEANING_DURATION_MS): CleaningSchedule {
  const durationSeconds = durationMs / 1000
  const count = Math.round(durationSeconds * SCHEDULE_SAMPLE_RATE) + 1
  const points: AudioPoint[] = []
  for (let index = 0; index < count; index += 1) {
    const t = (index / (count - 1)) * durationSeconds
    const edge = Math.min(1, t / 0.3) * Math.min(1, (durationSeconds - t) / 0.24)
    const freq = cleaningFrequency(t)
    const phase = 2 * Math.PI * ((t * pulseRate(t)) % 1)
    const pulse = Math.pow(Math.max(0, Math.sin(phase / 2)), 0.8)
    points.push({ t, frequency: freq, amplitude: Math.max(0, Math.min(1, (0.08 + 0.92 * pulse) * edge)) })
  }
  return { durationSeconds, points, sampleRate: SCHEDULE_SAMPLE_RATE }
}

export function getMixConfig(speakerCount: number): MixConfig {
  if (speakerCount === 1) return { lanes: [{ pan: 0, phase: 0, weight: 1 }], master: 0.26 }
  if (speakerCount === 2) return { lanes: [{ pan: -0.68, phase: 0, weight: 0.92 }, { pan: 0.68, phase: 0.5, weight: 0.92 }], master: 0.28 }
  return { lanes: [{ pan: -0.82, phase: 0, weight: 0.82 }, { pan: 0, phase: 0.33, weight: 1.18 }, { pan: 0.82, phase: 0.66, weight: 0.82 }], master: 0.29 }
}

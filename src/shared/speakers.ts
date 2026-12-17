import type { PlatformName, SpeakerCount } from './shortcut'

export interface SpeakerOption {
  count: SpeakerCount
  title: string
  tagline: string
  description: string
  badge?: string
  caution?: boolean
}

export const SPEAKER_OPTIONS: SpeakerOption[] = [
  { count: 1, title: '单扬声器', tagline: '轻度日常护理', description: '单路温和脉冲，适合定期清灰' },
  { count: 2, title: '双扬声器', tagline: '左右均衡清洁', description: '双路交替脉冲，适合日常使用', badge: '推荐' },
  { count: 3, title: '三扬声器', tagline: '三路叠加，请谨慎', description: '中置声能叠加，响度明显更高', badge: '谨慎', caution: true }
]

export const PLATFORM_LABEL: Record<PlatformName, string> = {
  darwin: 'macOS',
  win32: 'Windows',
  linux: 'Linux'
}

export const PLATFORM_KEY: Record<PlatformName, string> = {
  darwin: '⌘',
  win32: '⊞',
  linux: '⌨'
}

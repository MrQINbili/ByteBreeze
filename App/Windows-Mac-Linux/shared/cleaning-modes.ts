export type CleaningFeature = 'sound' | 'keyboard' | 'screen'
export type CleaningMode = 'sound' | 'keyboard' | 'screen' | 'keyboard-screen'

export const CLEANING_MODE_LABEL: Record<CleaningMode, string> = {
  sound: '声音清洁',
  keyboard: '键盘清洁',
  screen: '屏幕清洁',
  'keyboard-screen': '键盘 + 屏幕清洁'
}

const MODES: CleaningMode[] = ['sound', 'keyboard', 'screen', 'keyboard-screen']

export function parseCleaningMode(value: unknown): CleaningMode | null {
  return typeof value === 'string' && (MODES as string[]).includes(value) ? value as CleaningMode : null
}

export function deriveCleaningMode(features: CleaningFeature[]): CleaningMode | null {
  const hasSound = features.includes('sound')
  const hasKeyboard = features.includes('keyboard')
  const hasScreen = features.includes('screen')
  if (hasSound) return hasKeyboard || hasScreen ? null : 'sound'
  if (hasKeyboard && hasScreen) return 'keyboard-screen'
  if (hasKeyboard) return 'keyboard'
  if (hasScreen) return 'screen'
  return null
}

export function modeUsesKeyboard(mode: CleaningMode): boolean {
  return mode === 'keyboard' || mode === 'keyboard-screen'
}

export function modeUsesScreen(mode: CleaningMode): boolean {
  return mode === 'screen' || mode === 'keyboard-screen'
}

export function modeUsesSound(mode: CleaningMode): boolean {
  return mode === 'sound'
}

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { cloneDefaultSettings, mergeSettings, validateSettings, type Settings } from '../shared/shortcut'

export class SettingsStore {
  private settings: Settings

  constructor(private readonly filePath: string) {
    this.settings = this.read()
  }

  get(): Settings {
    return { speakerCount: this.settings.speakerCount, shortcut: [...this.settings.shortcut] }
  }

  update(patch: unknown): { ok: true; value: Settings } | { ok: false; message: string } {
    const validated = mergeSettings(this.settings, patch)
    if (!validated.ok) return validated
    this.settings = validated.value
    this.write()
    return { ok: true, value: this.get() }
  }

  private read(): Settings {
    try {
      if (!existsSync(this.filePath)) return cloneDefaultSettings()
      const parsed: unknown = JSON.parse(readFileSync(this.filePath, 'utf8'))
      const validated = validateSettings(parsed)
      return validated.ok ? validated.value : cloneDefaultSettings()
    } catch {
      return cloneDefaultSettings()
    }
  }

  private write(): void {
    const directory = path.dirname(this.filePath)
    mkdirSync(directory, { recursive: true })
    const temporary = `${this.filePath}.tmp`
    writeFileSync(temporary, JSON.stringify(this.settings, null, 2), { encoding: 'utf8', mode: 0o600 })
    renameSync(temporary, this.filePath)
  }
}

/// <reference types="node" />
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { DEFAULT_HABITICA_CONFIG, parseHabiticaConfig, type HabiticaConfig } from '../shared/habitica'

export class HabiticaConfigError extends Error {}

export function resolveHabiticaConfigPath(env: NodeJS.ProcessEnv = process.env): string {
  const dshHome = env.DSH_HOME?.trim()
  if (dshHome !== undefined && dshHome !== '') return join(dshHome, 'habitica', 'config.json')
  return join(homedir(), '.dsh', 'habitica', 'config.json')
}

export class HabiticaConfigStore {
  constructor(readonly path: string = resolveHabiticaConfigPath()) {}

  read(): HabiticaConfig {
    if (!existsSync(this.path)) return { ...DEFAULT_HABITICA_CONFIG }
    let value: unknown
    try {
      value = JSON.parse(readFileSync(this.path, 'utf8'))
    } catch {
      throw new HabiticaConfigError(`Unable to read Habitica configuration at ${this.path}.`)
    }
    const config = parseHabiticaConfig(value)
    if (config === undefined) throw new HabiticaConfigError(`Habitica configuration at ${this.path} is invalid.`)
    return config
  }

  write(config: HabiticaConfig): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    const temporary = `${this.path}.${process.pid}.tmp`
    writeFileSync(temporary, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 })
    renameSync(temporary, this.path)
  }
}

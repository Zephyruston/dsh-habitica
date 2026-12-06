import type { Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

export interface Config {
  greeting: string
  uppercase: boolean
  suffix: Volatile<string>
}

export const Config = z.object({
  greeting: z.string().default('Hello').description('Opening word of the greeting.'),
  uppercase: z.boolean().default(false).description('Render the greeting in upper case.'),
  suffix: z
    .string()
    .default('')
    .volatile()
    .description('Closing note appended to the greeting; live-updates without remounting the plugin.'),
})

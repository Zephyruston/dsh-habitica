import type { Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

export interface Config {
  baseUrl: Volatile<string>
  userId: Volatile<string>
  apiToken: Volatile<string>
  clientName: Volatile<string>
  requestTimeoutMs: Volatile<number>
  taskLimit: Volatile<number>
}

export const Config = z.object({
  baseUrl: z
    .string()
    .default('https://habitica.com')
    .volatile()
    .description('Base URL of the Habitica instance.'),
  userId: z
    .string()
    .default('')
    .volatile()
    .description('Habitica User ID from Settings > Site Data.'),
  apiToken: z
    .string()
    .default('')
    .volatile()
    .role('secret')
    .description('Habitica API Token from Settings > Site Data. Treat this like a password.'),
  clientName: z
    .string()
    .default('dsh-habitica')
    .volatile()
    .description('Value sent in the Habitica x-client header.'),
  requestTimeoutMs: z
    .number()
    .default(15_000)
    .min(1_000)
    .max(60_000)
    .step(1)
    .volatile()
    .description('Timeout for each Habitica API request in milliseconds.'),
  taskLimit: z
    .number()
    .default(100)
    .min(1)
    .max(500)
    .step(1)
    .volatile()
    .description('Maximum number of tasks returned by the habitica_list_tasks model tool.'),
})

export const PLUGIN_ID = 'dsh-plugin-template'
export const GREETING_ROUTE = '/dsh-plugin-template/api/greeting'

export interface GreetingStyle {
  greeting: string
  uppercase: boolean
  suffix: string
}

export function formatGreeting(name: string, style: GreetingStyle): string {
  const subject = name.trim() === '' ? 'world' : name.trim()
  const line = `${style.greeting}, ${subject}!${style.suffix === '' ? '' : ` ${style.suffix}`}`
  return style.uppercase ? line.toUpperCase() : line
}

export const DICTS: Record<string, Record<string, string>> = {
  en: {
    'panel.title': 'Greeting',
    'panel.subject': 'Subject',
    'panel.action': 'Greet',
    'panel.empty': 'Press Greet to ask the host for a greeting.',
    'panel.failed': 'The host did not answer. Is the plugin running?',
  },
  zh: {
    'panel.title': '问候',
    'panel.subject': '称呼',
    'panel.action': '问候',
    'panel.empty': '按下「问候」,向 host 请求一句问候语。',
    'panel.failed': 'host 没有响应,请确认插件已启动。',
  },
}

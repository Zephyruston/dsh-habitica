import { defineTool, ToolArgsError, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { TASK_TYPES, type TaskInput, type TaskUpdate } from '../shared/habitica'
import { ensureHabiticaCron, readHabiticaTasks, readHabiticaUser, type HabiticaApi } from './habitica'

const textOutput = {
  schema: { type: 'string' } as const,
  render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }],
}

function serialize(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

export function createHabiticaTools(client: HabiticaApi, taskLimit: () => number): ToolDefinition[] {
  return [
    defineTool({
      name: 'habitica_get_user',
      description: 'Read the configured Habitica user profile and character stats, including HP, MP, XP, level, gold, and class.',
      parameters: {},
      output: textOutput,
      execute: async (_args, exec) => serialize(await readHabiticaUser(client, exec.signal)),
    }),
    defineTool({
      name: 'habitica_list_tasks',
      description: 'List Habitica tasks for the configured user. Optionally filter by habit, daily, todo, or reward type.',
      parameters: {
        type: { type: 'string', enum: TASK_TYPES, description: 'Optional Habitica task type filter.' },
      },
      output: textOutput,
      execute: async (args, exec) => {
        const tasks = await readHabiticaTasks(client, args.type, exec.signal)
        const retained = tasks.slice(0, taskLimit())
        return serialize({ tasks: retained, truncated: tasks.length > retained.length })
      },
    }),
    defineTool({
      name: 'habitica_create_task',
      description: 'Create a Habitica task. Confirm the task text and type with the user before creating it.',
      parameters: {
        text: { type: 'string', required: true, description: 'Task title.' },
        type: { type: 'string', enum: TASK_TYPES, description: 'Task type; defaults to todo.' },
        notes: { type: 'string', description: 'Optional task notes.' },
        priority: { type: 'integer', enum: [1, 2, 3], description: 'Optional task priority from easy to hard.' },
        value: { type: 'number', description: 'Optional Habitica task value.' },
      },
      output: textOutput,
      execute: async (args, exec) => {
        const text = args.text.trim()
        if (text === '') throw new ToolArgsError(['text must not be empty'])
        const input: TaskInput = { text, type: args.type ?? 'todo' }
        if (args.notes !== undefined) input.notes = args.notes
        if (args.priority !== undefined) input.priority = args.priority
        if (args.value !== undefined) input.value = args.value
        return serialize(await client.createTask(input, exec.signal))
      },
    }),
    defineTool({
      name: 'habitica_update_task',
      description: 'Update a Habitica task by ID. Provide at least one field to change.',
      parameters: {
        id: { type: 'string', required: true, description: 'Habitica task ID.' },
        text: { type: 'string', description: 'New task title.' },
        type: { type: 'string', enum: TASK_TYPES, description: 'New task type.' },
        notes: { type: 'string', description: 'New task notes.' },
        priority: { type: 'integer', enum: [1, 2, 3], description: 'New task priority from easy to hard.' },
        value: { type: 'number', description: 'New Habitica task value.' },
      },
      output: textOutput,
      execute: async (args, exec) => {
        const update: TaskUpdate = {}
        if (args.text !== undefined) {
          const text = args.text.trim()
          if (text === '') throw new ToolArgsError(['text must not be empty'])
          update.text = text
        }
        if (args.type !== undefined) update.type = args.type
        if (args.notes !== undefined) update.notes = args.notes
        if (args.priority !== undefined) update.priority = args.priority
        if (args.value !== undefined) update.value = args.value
        if (Object.keys(update).length === 0) throw new ToolArgsError(['at least one task field is required'])
        return serialize(await client.updateTask(args.id, update, exec.signal))
      },
    }),
    defineTool({
      name: 'habitica_score_task',
      description: 'Score a Habitica task up or down. Use up to complete or reward it and down to reverse or penalize it.',
      parameters: {
        id: { type: 'string', required: true, description: 'Habitica task ID.' },
        direction: { type: 'string', enum: ['up', 'down'], required: true, description: 'Score direction.' },
      },
      output: textOutput,
      execute: async (args, exec) => {
        await ensureHabiticaCron(client, exec.signal)
        return serialize(await client.scoreTask(args.id, args.direction, exec.signal))
      },
    }),
  ]
}

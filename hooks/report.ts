import type { Report } from '../types'

export const TOOL_SPEC = {
  title: 'Report progress',
  description:
    'For subagents only: shows the person how far your task is. Give the steps of your whole task, how many are finished, and what you are doing now.',
  inputSchema: {
    type: 'object',
    properties: {
      steps: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        description: 'Every step of the task, a few words each',
      },
      done: { type: 'integer', minimum: 0, description: 'How many of them are finished' },
      doing: { type: 'string', description: 'What you are doing now, in a few words' },
    },
    required: ['steps', 'done', 'doing'],
  },
  isDeferred: false,
  isConcurrencySafe: true,
} as const

/** Added to the end of an agent's task. */
export const REQUEST = `

If you have the tool mcp__agent-progress-bar__report_progress, use it to show the person your progress: call it once before you start, with 3 to 10 steps that cover this whole task and done: 0, and again each time you finish a step. Make the last call with every step done. Do not mention these calls in your answer.`

/** Text from an agent as one plain line: no line breaks, escapes or invisible marks. */
export const plain = (text: unknown): string =>
  typeof text === 'string'
    ? text
        .slice(0, 500)
        .normalize('NFC')
        .replace(/[\p{C}\p{Z}\s]+/gu, ' ')
        .trim()
    : ''

/** The report in a call's input, or undefined when the input is of another shape. */
export const reportOf = (input: unknown, at: number): Report | undefined => {
  const { steps, done, doing } = (input ?? {}) as Record<string, unknown>

  if (!Array.isArray(steps) || steps.length === 0 || typeof done !== 'number' || !Number.isFinite(done)) {
    return undefined
  }

  const total = steps.length

  return { total, done: Math.min(total, Math.max(0, Math.floor(done))), doing: plain(doing), at }
}

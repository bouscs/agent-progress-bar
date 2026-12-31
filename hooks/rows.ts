import type { AgentInfo } from 'claude-code'

import type { AgentBand, AgentRow, Report } from '../types'
import { plain } from './report'
import type { Words } from './words'

const MAX_ROWS = 6
const STALLED_MS = 5 * 60_000

/** `waiting` is an agent held by work it started itself, so it has not ended. */
export const isRunning = (agent: AgentInfo): boolean =>
  agent.status === 'running' || agent.status === 'pending' || agent.status === 'waiting'

/** Coarse on purpose: the row changes at most once every ten seconds. */
const timeOf = (ms: number): string => {
  const seconds = Math.floor(ms / 1000)

  if (seconds < 60) {
    return `${Math.floor(seconds / 10) * 10} s`
  }

  const minutes = Math.floor(seconds / 60)

  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`
}

const stepsOf = (report: Report | undefined): AgentRow['steps'] => {
  if (!report) {
    return null
  }

  const { done, total } = report

  // 199 of 200 rounds to 100, and only a finished list may say 100.
  return { percent: done === total ? 100 : Math.min(99, Math.round((100 * done) / total)), done, total }
}

const actionOf = (idle: number | undefined, words: Words): string => {
  if (idle === undefined) {
    return ''
  }

  if (idle >= STALLED_MS) {
    return words.stopped(timeOf(idle))
  }

  return idle < 10_000 ? words.justNow : words.lastAction(timeOf(idle))
}

const rowOf = (
  agent: AgentInfo,
  report: Report | undefined,
  lastAction: number | undefined,
  now: number,
  words: Words,
): AgentRow => {
  const name = plain(agent.description) || words.agent
  const steps = stepsOf(report)

  if (!isRunning(agent)) {
    const wasCut = agent.status === 'failed' || agent.status === 'killed'

    return { name, steps, doing: wasCut ? words.interrupted : words.finished, action: '', tone: 'quiet' }
  }

  const idle = lastAction === undefined ? undefined : Math.max(0, now - lastAction)

  return {
    name,
    steps,
    doing: report ? report.doing : words.notReported,
    action: actionOf(idle, words),
    tone: idle !== undefined && idle >= STALLED_MS ? 'warning' : 'normal',
  }
}

/** What the band shows, or null when no agent is running. */
export const bandOf = (
  agents: readonly AgentInfo[],
  reports: Readonly<Record<string, Report>>,
  lastActions: ReadonlyMap<string, number>,
  now: number,
  words: Words,
): AgentBand | null => {
  const byStart = [...agents].sort((a, b) => a.startTime - b.startTime)
  const running = byStart.filter(isRunning)
  const oldest = running[0]

  if (oldest === undefined) {
    return null
  }

  // One that ended stays while others of its time still run.
  const ended = byStart
    .filter(agent => !isRunning(agent) && agent.status !== 'idle')
    .filter(({ id }) => Math.max(reports[id]?.at ?? 0, lastActions.get(id) ?? 0) > oldest.startTime)
    .reverse()

  const all = [...running, ...ended]
  const shown = all.length > MAX_ROWS ? all.slice(0, MAX_ROWS - 1) : all

  return {
    rows: shown
      .sort((a, b) => a.startTime - b.startTime)
      .map(agent => rowOf(agent, reports[agent.id], lastActions.get(agent.id), now, words)),
    hidden: all.length - shown.length,
  }
}

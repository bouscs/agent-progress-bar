import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentBand } from '../types'
import { linesOf } from './layout'
import { REQUEST, reportOf, TOOL_SPEC } from './report'
import { bandOf, isRunning } from './rows'
import { wordsFor } from './words'
import type { Words } from './words'

const PERIOD_MS = 2000

const band = atom({ plugin: 'agent-progress-bar', key: 'band' } as const, null)
const reports = atom({ plugin: 'agent-progress-bar', key: 'reports' } as const, {})

const lastActions = new Map<string, number>()
let isBusy = false

async function noteAction($: EngineInterface, agentId: string) {
  try {
    lastActions.set(agentId, await $.clock.now())
  } catch {
    // The agent's call matters more than its time on the band.
  }
}

/** Writes only a changed band, since each write draws it again. */
async function show($: EngineInterface, next: AgentBand | null) {
  const shown = await read($, band)

  if (JSON.stringify(shown) !== JSON.stringify(next)) {
    await update($, band, () => next)
  }
}

async function tick($: EngineInterface, words: Words) {
  if (isBusy) {
    return
  }

  isBusy = true

  try {
    const agents = await $.agent.list()
    const said = await read($, reports)

    await show($, bandOf(agents, said, lastActions, await $.clock.now(), words))

    if (!agents.some(isRunning) && Object.keys(said).length > 0) {
      await update($, reports, () => ({}))
      lastActions.clear()
    }
  } catch {
    // The next tick tries again.
  } finally {
    isBusy = false
  }
}

export const register: Register = (on, options) => {
  const words = wordsFor(options.language)

  // Hooked from here, so a session nobody watches gets no band, tool or request.
  on('session.start', async ($, e, next) => {
    if (!e.isInteractive) {
      return next(e)
    }

    await $.tool.register({ name: 'report_progress', ...TOOL_SPEC })

    on('agent.spawn', ($, e, next) => next({ ...e, prompt: e.prompt + REQUEST }))

    on('tool.call', async ($, e, next) => {
      const { agentId } = e

      if (agentId === undefined) {
        return next(e)
      }

      await noteAction($, agentId)

      try {
        return await next(e)
      } finally {
        await noteAction($, agentId)
      }
    })

    // Answered here, before the permission check, so a report never asks the person.
    on('tool.call', { tool: 'mcp__agent-progress-bar__report_progress' }, async ($, e) => {
      const { agentId } = e

      if (agentId === undefined) {
        return { result: 'Only subagents report progress. Nothing was shown.' }
      }

      const report = reportOf(e, await $.clock.now())

      if (!report) {
        return { result: 'Not shown: give steps (a list with at least one), done (a number) and doing (text).' }
      }

      await update($, reports, all => ({ ...all, [agentId]: report }))

      return { result: 'Shown.' }
    })

    on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
      const shown = e.props.hasSurvey ? null : await read($, band)

      if (shown === null) {
        return next(e)
      }

      const { Box, Text } = $.ui.resolve(e)
      const lines = linesOf(shown, e.props.bodyColumns, words)

      return (
        <Box flexDirection="column">
          {lines.map((line, index) => {
            const tone = shown.rows[index]?.tone ?? 'quiet'

            return (
              <Text
                wrap="truncate-end"
                maxLines={1}
                mono
                dimColor={tone === 'quiet'}
                color={tone === 'warning' ? 'warning' : undefined}
              >
                {line}
              </Text>
            )
          })}
        </Box>
      )
    })

    $.clock.every(PERIOD_MS, () => void tick($, words))

    return next(e)
  })
}

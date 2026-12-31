import type { AgentInfo, On } from 'claude-code'
import { describe, expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'

const HOME = '/work/project'
const START = 1_800_000_000_000
const MINUTE = 60_000
const TOOL = 'mcp__agent-progress-bar__report_progress'

type World = { agents: AgentInfo[]; calls: string[]; prompts: string[]; asked: string[]; clock: MockClock }

const agent = (id: string, description: string, more: Partial<AgentInfo> = {}): AgentInfo => ({
  id,
  description,
  type: 'general-purpose',
  status: 'running',
  kind: 'local_agent',
  taskStatus: 'running',
  label: description,
  startTime: START,
  cwd: HOME,
  tokenCount: 0,
  tokenSamples: [],
  hasRow: true,
  ...more,
})

const listOf = (total: number) => Array.from({ length: total }, (_, i) => `step ${i}`)

/** Stands for the engine beneath the mod, and starts the session. */
const open = async ($: Engine, on: On, isInteractive = true): Promise<World> => {
  const world: World = { agents: [], calls: [], prompts: [], asked: [], clock: mock.clock(on, { now: START }) }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.register', (_, e) => {
    world.calls.push(`register ${e.name}`)

    return { value: { tool: TOOL } }
  })
  on('tool.call', (_, e) => {
    world.asked.push(e.tool)

    return { result: {} }
  })
  on('agent.list', () => {
    world.calls.push('agent.list')

    return { value: world.agents }
  })
  on('agent.spawn', (_, e) => {
    world.prompts.push(e.prompt)

    return { model: 'haiku', agentId: 'a1' }
  })
  on('state.set', (_, e, next) => {
    world.calls.push('state.set')

    return next(e)
  })

  await $.session.start({ cwd: HOME, surface: isInteractive ? 'terminal' : null, isInteractive })

  return world
}

const say = ($: Engine, agentId: string | undefined, done: unknown, total: number, doing: string) =>
  $.tool.call({ tool: TOOL, steps: listOf(total), done, doing, ...(agentId ? { agentId } : {}) } as never)

const linesAt = async ($: Engine, bodyColumns = 105, hasSurvey = false) => {
  const ui = await $.ui.mount({
    plugin: 'agent-progress-bar',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: {
      hasSurvey,
      isCollapsed: false,
      isWorking: true,
      maxRows: 20,
      bodyColumns,
      scroll: { offset: 0, bodyRows: 20 },
      view: {},
    },
  })
  const found = await ui.findAll({ type: 'Text' })
  await ui.unmount()

  return found
}

const textAt = async ($: Engine, bodyColumns?: number, hasSurvey?: boolean) =>
  (await linesAt($, bodyColumns, hasSurvey)).map(({ text }) => text).join('\n')

const spawn = ($: Engine) =>
  $.agent.spawn({ prompt: 'Find the bug.', description: 'find bug', subagentType: 'general-purpose' } as never)

describe('what agents are given', () => {
  test('a tool, and a request to use it after the task', async ($, on) => {
    const world = await open($, on)
    await spawn($)

    expect(world.calls).toContain('register report_progress')
    expect(world.prompts[0]).toMatch(/^Find the bug\.\n\n/)
    expect(world.prompts[0]).toContain(TOOL)
  })

  test('nothing in a session nobody watches', async ($, on) => {
    const world = await open($, on, false)
    world.agents = [agent('a1', 'find bug')]
    await spawn($)
    await world.clock.advance(10_000)

    expect(world.prompts).toEqual(['Find the bug.'])
    expect(world.calls).toEqual([])
    expect(await textAt($)).toBe('')
  })

  test('a report is answered by the mod itself, so it asks for no permission', async ($, on) => {
    const world = await open($, on)
    await say($, 'a1', 1, 5, 'reading')

    expect(world.asked).toEqual([])
  })
})

describe('what a row says', () => {
  test('percentage, bar, count, task and last action', async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'find the bug')]
    await say($, 'a1', 3, 9, 'writing the tests')
    await world.clock.advance(14_000)

    expect(await textAt($)).toBe(
      'find the bug ███████░░░░░░░░░░░░░  33%  3/9  writing the tests  last action 10 s ago',
    )
  })

  test('in Portuguese', { options: { language: 'pt' } }, async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'achar o erro'), agent('a2', 'escrever textos')]
    await say($, 'a1', 1, 2, 'lendo')
    await world.clock.advance(14_000)
    const text = await textAt($)

    expect(text).toContain('última ação há 10 s')
    expect(text).toContain('ainda não informou')
  })

  test('nothing reported: description, no percentage, however long it takes', async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'find\nthe bug')]
    await say($, undefined, 1, 5, 'from the main loop')
    await world.clock.advance(20 * MINUTE)

    expect(await textAt($)).toBe('find the bug  no steps reported yet')
  })

  test('two agents with one description keep their own numbers', async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'review'), agent('a2', 'review', { startTime: START + 1 })]
    await say($, 'a1', 1, 4, 'first')
    await say($, 'a2', 3, 4, 'second')
    await world.clock.advance(2000)
    const [first, second] = (await textAt($)).split('\n')

    expect(first).toContain('25%  1/4  first')
    expect(second).toContain('75%  3/4  second')
  })

  test('only a finished list says 100%, and more than all is all', async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'long'), agent('a2', 'over', { startTime: START + 1 })]
    await say($, 'a1', 199, 200, 'last one')
    await say($, 'a2', 9, 3, 'done')
    await world.clock.advance(2000)
    const [first, second] = (await textAt($)).split('\n')

    expect(first).toContain(' 99%  199/200')
    expect(second).toContain('100%  3/3')
  })

  for (const [name, input] of Object.entries({
    'no steps': { steps: [], done: 0, doing: 'x' },
    'done as text': { steps: ['a'], done: '1', doing: 'x' },
    nothing: {},
  })) {
    test(`a broken report (${name}) changes nothing`, async ($, on) => {
      const world = await open($, on)
      world.agents = [agent('a1', 'find bug')]
      await say($, 'a1', 1, 2, 'reading')
      await $.tool.call({ tool: TOOL, agentId: 'a1', ...input } as never)
      await world.clock.advance(2000)

      expect(await textAt($)).toContain('50%  1/2  reading')
    })
  }

  test('an agent stopped for six minutes is in the warning colour, until it acts', async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'find bug')]
    await say($, 'a1', 1, 5, 'reading')
    await world.clock.advance(5 * MINUTE - 2000)
    expect((await linesAt($))[0]?.text).toContain('last action 4 min ago')

    await world.clock.advance(MINUTE + 4000)
    const [row] = await linesAt($)
    expect(row?.text).toMatch(/no action for 6 min\?$/)
    expect(row?.props.color).toBe('warning')

    await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })
    await world.clock.advance(2000)
    const [after] = await linesAt($)
    expect(after?.text).toContain('last action just now')
    expect(after?.props.color).toBeUndefined()
  })
})

describe('which rows show', () => {
  test('no agents: no band; it leaves with the last agent and forgets its report', async ($, on) => {
    const world = await open($, on)
    await world.clock.advance(4000)
    expect(await textAt($)).toBe('')

    world.agents = [agent('a1', 'find bug')]
    await say($, 'a1', 1, 5, 'reading')
    await world.clock.advance(2000)
    expect(await textAt($)).toContain('20%')

    world.agents = [agent('a1', 'find bug', { status: 'completed', taskStatus: 'completed' })]
    await world.clock.advance(2000)
    expect(await textAt($)).toBe('')

    world.agents = [agent('a1', 'find bug')]
    await world.clock.advance(2000)
    expect(await textAt($)).not.toContain('%')
  })

  test('those that ended meanwhile stay, older ones do not', async ($, on) => {
    const world = await open($, on)
    world.agents = [
      agent('a0', 'old one', { startTime: START - MINUTE, status: 'completed', taskStatus: 'completed' }),
      agent('a1', 'looks', { status: 'completed', taskStatus: 'completed' }),
      agent('a2', 'prices', { startTime: START + 1, status: 'killed', taskStatus: 'killed' }),
      agent('a3', 'texts', { startTime: START }),
    ]
    await world.clock.advance(1000)
    await say($, 'a1', 9, 9, 'done')
    await say($, 'a2', 1, 2, 'reading')
    await world.clock.advance(2000)
    const text = await textAt($)

    expect(text.split('\n')).toHaveLength(3)
    expect(text).toMatch(/looks .*100% .*finished/)
    expect(text).toMatch(/prices .* 50% .*interrupted/)
    expect(text).toMatch(/texts .*no steps reported yet/)
    expect(text).not.toContain('old one')
  })

  test('six lines at most, none wider than the band', async ($, on) => {
    const world = await open($, on)
    world.agents = Array.from({ length: 9 }, (_, i) =>
      agent(`a${i}`, `agent ${i} with quite a long name for a task`, { startTime: START + i }),
    )
    for (let i = 0; i < 8; i += 2) {
      await say($, `a${i}`, i, 12, 'doing something that takes a good many words to say out loud')
    }
    await world.clock.advance(30_000)

    for (const width of [75, 105, 200]) {
      const rows = await linesAt($, width)
      expect(rows).toHaveLength(6)
      expect(rows.at(-1)?.text).toBe('and 4 more')
      for (const { text } of rows) {
        expect([...text].length).toBeLessThanOrEqual(Math.min(width, 110))
      }
      expect(rows[0]?.text).toMatch(/last action 30 s ago$/)
    }
  })

  test('yields to a survey', async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'find bug')]
    await world.clock.advance(2000)

    expect(await textAt($, 105, true)).toBe('')
  })

  test('writes only when something shown changed', async ($, on) => {
    const world = await open($, on)
    world.agents = [agent('a1', 'find bug')]
    await world.clock.advance(20_000)

    expect(world.calls.filter(name => name === 'state.set')).toHaveLength(1)
  })
})

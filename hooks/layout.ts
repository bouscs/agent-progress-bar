import type { AgentBand, AgentRow } from '../types'
import type { Words } from './words'

const MAX_WIDTH = 110
const WIDE = 95
const NOTE_WIDTH = 21

const lengthOf = (text: string): number => [...text].length

const cut = (text: string, width: number): string =>
  lengthOf(text) <= width ? text : `${[...text].slice(0, Math.max(0, width - 1)).join('')}…`

const fit = (text: string, width: number): string => {
  const short = cut(text, width)

  return short + ' '.repeat(Math.max(0, width - lengthOf(short)))
}

const longest = (texts: readonly string[]): number => Math.max(0, ...texts.map(lengthOf))

const countOf = ({ steps }: AgentRow): string => (steps ? `${steps.done}/${steps.total}` : '')

/** The band as lines of equal columns, each at most `columns` cells long. */
export const linesOf = ({ rows, hidden }: AgentBand, columns: number, words: Words): string[] => {
  const width = Math.min(columns, MAX_WIDTH)
  const cells = width >= WIDE ? 20 : 10
  const informed = rows.filter(({ steps }) => steps !== null)
  const nameWidth = Math.min(width >= WIDE ? 20 : 14, longest(informed.map(({ name }) => name)))
  const countWidth = longest(rows.map(countOf))
  const actionWidth = longest(rows.map(({ action }) => action))

  // name, bar, percent and count, with the gaps between them
  const headWidth =
    informed.length > 0
      ? nameWidth + 1 + cells + 1 + 4 + 2 + countWidth
      : longest(rows.map(({ name }) => name))
  const room = width - 2 - (actionWidth > 0 ? actionWidth + 2 : 0)
  const doingWidth = Math.max(
    0,
    Math.min(room - headWidth, longest(rows.map(({ doing }) => doing))),
  )

  const lines = rows.map(row => {
    const { name, steps, doing, action } = row

    if (steps === null) {
      const whole = headWidth + 2 + doingWidth
      const noteWidth = Math.max(NOTE_WIDTH, doingWidth)
      const total = Math.min(whole, room + 2)

      return `${fit(name, total - noteWidth - 2)}  ${fit(doing, noteWidth)}  ${action}`
    }

    const full = Math.round((steps.percent * cells) / 100)
    const bar = '█'.repeat(full) + '░'.repeat(cells - full)
    const percent = `${steps.percent}%`.padStart(4)
    const head = `${fit(name, nameWidth)} ${bar} ${percent}  ${fit(countOf(row), countWidth)}`

    return `${head}  ${fit(doing, doingWidth)}  ${action}`
  })

  return [...lines, ...(hidden > 0 ? [words.more(hidden)] : [])].map(line =>
    cut(line.trimEnd(), width),
  )
}

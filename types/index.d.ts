/** What an agent last reported about its own work. */
export type Report = {
  total: number
  done: number
  doing: string
  /** When it was reported, in ms since 1970. */
  at: number
}

export type AgentRow = {
  name: string
  /** null while the agent has reported nothing. */
  steps: { percent: number; done: number; total: number } | null
  doing: string
  /** How long since its last tool call; empty while none has been seen. */
  action: string
  tone: 'normal' | 'warning' | 'quiet'
}

export type AgentBand = { rows: AgentRow[]; hidden: number }

declare module 'claude-code' {
  interface McpToolInputs {
    'mcp__agent-progress-bar__report_progress': { steps: string[]; done: number; doing: string }
  }

  interface PluginState {
    'agent-progress-bar': {
      band: AgentBand | null
      /** By agent id. Kept here so that a reload of the mod loses none. */
      reports: Record<string, Report>
    }
  }
}

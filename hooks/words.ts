export type Words = {
  agent: string
  notReported: string
  finished: string
  interrupted: string
  justNow: string
  lastAction: (time: string) => string
  stopped: (time: string) => string
  more: (count: number) => string
}

const en: Words = {
  agent: 'agent',
  notReported: 'no steps reported yet',
  finished: 'finished',
  interrupted: 'interrupted',
  justNow: 'last action just now',
  lastAction: time => `last action ${time} ago`,
  stopped: time => `no action for ${time}?`,
  more: count => `and ${count} more`,
}

const pt: Words = {
  agent: 'agente',
  notReported: 'ainda não informou',
  finished: 'terminou',
  interrupted: 'foi interrompido',
  justNow: 'última ação agora',
  lastAction: time => `última ação há ${time}`,
  stopped: time => `parado há ${time}?`,
  more: count => `e mais ${count}`,
}

export const wordsFor = (language: unknown): Words => (language === 'pt' ? pt : en)

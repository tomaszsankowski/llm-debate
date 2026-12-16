export type Traits = Record<
  'escalation' | 'openness' | 'reactivity' | 'risk' | 'aggression' | 'dominance',
  number | null
>
export type Agent = {
  name: string
  role: string
  position: string
  goal: string
  instructions: string
  traits: Traits
  traits_enabled?: boolean
  max_tokens: number
}
export type Config = {
  name: string
  model: string
  topic: string
  question: string
  context: string
  first_speaker: 'A' | 'B' | 'random'
  rounds: number
  agents: [Agent, Agent]
}
export type Settings = {
  model: string
  models: Record<string, string>
  prompt_version: string
  levels: string[]
  traits: Record<keyof Traits, { label: string; low: string; high: string; instructions: string[] }>
}
export type Health = {
  api_key_configured: boolean
  active_debate_id: string | null
}
export type Status =
  | 'running'
  | 'pausing'
  | 'waiting'
  | 'paused'
  | 'error'
  | 'stopped'
  | 'completed'
  | 'interrupted'
export type Attempt = {
  id: string
  agent_index: number
  turn: number
  round: number
  number: number
  status: 'streaming' | 'completed' | 'failed' | 'interrupted'
  started_at: string
  finished_at: string | null
  duration_ms: number | null
  content: string
  end_requested?: boolean
  end_confirmed?: boolean
  finish_reason: string | null
  usage: { prompt_tokens?: number; completion_tokens?: number } | null
  metadata: Record<string, unknown>
  error: { code: string; message: string; retry_after?: number | null } | null
  request?: Record<string, unknown>
}
export type Message = {
  id: string
  attempt_id: string
  agent_index: number
  turn: number
  round: number
  content: string
  end_requested?: boolean
  created_at: string
}
export type Debate = {
  id: string
  schema_version: number
  prompt_version: string
  revision: number
  created_at: string
  updated_at: string
  model: string
  provider: string
  config: Config
  first_agent: number
  status: Status
  reason: string | null
  retry_at: string | null
  messages: Message[]
  attempts: Attempt[]
}
export type Summary = {
  id: string
  name: string
  model?: string
  topic: string
  created_at: string
  status: Status
  turns: number
  rounds: number
}

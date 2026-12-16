import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  Copy,
  Download,
  Pause,
  Play,
  SkipForward,
  Square,
} from 'lucide-react'
import { api, date, navigate } from '../api/client'
import { ConfigDetails } from '../components/ConfigDetails'
import { StatusBadge } from '../components/StatusBadge'
import { Button, Loading, Notice } from '../components/ui'
import { migrateLegacyTraits } from '../defaults'
import type { Config, Debate, Settings } from '../types'

export function Conversation({
  id,
  onCopy,
  onChange,
  settings,
}: {
  id: string
  onCopy: (config: Config) => void
  onChange: () => void
  settings: Settings
}) {
  const [debate, setDebate] = useState<Debate | null>(null)
  const [error, setError] = useState('')
  const [disconnected, setDisconnected] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    const accept = (next: Debate) => {
      if (alive) setDebate((old) => (!old || next.revision >= old.revision ? next : old))
    }
    void api<Debate>(`/debates/${id}`)
      .then(accept)
      .catch((error) => {
        if (alive) setError(error.message)
      })
    const source = new EventSource(`/api/debates/${id}/events`)
    source.addEventListener('snapshot', (event) => {
      accept(JSON.parse((event as MessageEvent).data))
      setDisconnected(false)
    })
    source.addEventListener('deleted', () => {
      source.close()
      if (alive) navigate('/history')
    })
    source.onerror = () => {
      if (alive) setDisconnected(true)
    }
    return () => {
      alive = false
      source.close()
    }
  }, [id])
  async function control(action: 'pause' | 'resume' | 'step' | 'stop') {
    setBusy(true)
    setError('')
    try {
      const next = await api<Debate>(`/debates/${id}/control`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      })
      setDebate((old) => (!old || next.revision >= old.revision ? next : old))
      onChange()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (!debate) return error ? <Notice error>{error}</Notice> : <Loading />
  return (
    <ConversationContent
      debate={debate}
      busy={busy}
      error={error}
      disconnected={disconnected}
      control={control}
      onCopy={onCopy}
      settings={settings}
    />
  )
}

function ConversationContent({
  debate,
  busy,
  error,
  disconnected,
  control,
  onCopy,
  settings,
}: {
  debate: Debate
  busy: boolean
  error: string
  disconnected: boolean
  control: (action: 'pause' | 'resume' | 'step' | 'stop') => Promise<void>
  onCopy: (config: Config) => void
  settings: Settings
}) {
  const [follow, setFollow] = useState(true)
  const viewport = useRef<HTMLDivElement>(null)
  const current = debate.attempts.find((attempt) => attempt.status === 'streaming')
  const active = ['running', 'pausing', 'waiting'].includes(debate.status)
  const terminal = ['stopped', 'completed'].includes(debate.status)
  const archived = debate.provider !== 'gemini'
  const nextIndex = (debate.first_agent + debate.messages.length) % 2
  const round = terminal
    ? (debate.messages.at(-1)?.round ?? 1)
    : Math.min(debate.config.rounds, Math.floor(debate.messages.length / 2) + 1)
  useEffect(() => {
    if (follow && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight
  }, [follow, debate.messages.length, current?.content])
  return (
    <>
      <a className="back-link" href="#/history">
        <ArrowLeft size={14} /> Wszystkie debaty
      </a>
      <div className="page-heading conversation-heading">
        <div>
          <h1>{debate.config.name}</h1>
          {debate.config.question && <p>{debate.config.question}</p>}
        </div>
        <div className="button-row">
          <Button
            variant="outline"
            onClick={() =>
              onCopy(
                debate.schema_version === 1 ? migrateLegacyTraits(debate.config) : debate.config,
              )
            }
          >
            <Copy size={16} /> Użyj tych ustawień
          </Button>
          <Button variant="outline" asChild>
            <a href={`/api/debates/${debate.id}/export`} download>
              <Download size={16} /> Eksport JSON
            </a>
          </Button>
        </div>
      </div>
      {error && <Notice error>{error}</Notice>}
      {archived && (
        <Notice>
          To zapis z nieobsługiwanego już API. Możesz go odczytać, wyeksportować lub użyć ustawień w
          nowej debacie Gemini.
        </Notice>
      )}
      {disconnected && (
        <Notice>
          Połączenie z podglądem zostało przerwane. Trwa ponowne łączenie; zapisane wypowiedzi
          pozostają dostępne.
        </Notice>
      )}
      <section className="card transcript-card">
        <div className="transcript-header">
          <div>
            <StatusBadge status={debate.status} />
            <span className="subtle">
              {debate.messages.length} / {debate.config.rounds * 2} wypowiedzi
            </span>
          </div>
          <span className="subtle">
            Runda {round} z {debate.config.rounds}
          </span>
        </div>
        <div className="progress-track">
          <div
            style={{ width: `${(100 * debate.messages.length) / (debate.config.rounds * 2)}%` }}
          />
        </div>
        <div className="transcript" ref={viewport} aria-label="Przebieg debaty" tabIndex={0}>
          {debate.messages.map((message) => (
            <article
              className={`message agent-${message.agent_index}`}
              key={message.id}
              data-testid="public-message"
            >
              <div className="message-author">
                <span className="avatar">{'AB'[message.agent_index]}</span>
                <strong>{debate.config.agents[message.agent_index].name}</strong>
                <span>
                  Runda {message.round} · tura {message.turn}
                </span>
              </div>
              <div className="message-bubble">
                <p>{message.content}</p>
              </div>
            </article>
          ))}
          {current && (
            <article className={`message agent-${current.agent_index} draft-message`}>
              <div className="message-author">
                <span className="avatar">{'AB'[current.agent_index]}</span>
                <strong>{debate.config.agents[current.agent_index].name}</strong>
                <span className="typing-label">
                  Tworzy wypowiedź<span className="typing-dots">…</span>
                </span>
              </div>
              <div className="message-bubble">
                <p>{current.content || 'Oczekiwanie na odpowiedź modelu…'}</p>
              </div>
            </article>
          )}
          {!current && !terminal && (
            <div className="next-speaker">
              Następna wypowiedź: <strong>{debate.config.agents[nextIndex].name}</strong>
            </div>
          )}
          {terminal && (
            <div className="conversation-end">
              <span />
              <strong>
                {debate.status === 'completed' ? 'Debata zakończona' : 'Debata zatrzymana'}
              </strong>
              <span />
            </div>
          )}
        </div>
        {(debate.reason || debate.retry_at) && (
          <div className="conversation-status" role="status">
            {debate.reason}
            {debate.retry_at && <span> Ponowienie: {date(debate.retry_at)}.</span>}
          </div>
        )}
        <div className="conversation-controls">
          <div className="button-row">
            {active ? (
              <Button
                variant="outline"
                disabled={busy || debate.status === 'pausing'}
                onClick={() => void control('pause')}
              >
                <Pause size={15} /> Pauza
              </Button>
            ) : (
              <Button
                disabled={busy || terminal || archived}
                onClick={() => void control('resume')}
              >
                <Play size={15} /> Wznów
              </Button>
            )}
            <Button
              variant="outline"
              disabled={busy || active || terminal || archived}
              onClick={() => void control('step')}
            >
              <SkipForward size={16} /> Jedna wypowiedź
            </Button>
            <Button
              variant="ghost"
              disabled={busy || terminal}
              onClick={() => void control('stop')}
            >
              <Square size={14} /> Zatrzymaj
            </Button>
          </div>
          <Button
            variant="ghost"
            size="small"
            aria-pressed={follow}
            onClick={() => setFollow((value) => !value)}
          >
            <ArrowDown size={15} />
            {follow ? 'Śledzenie włączone' : 'Śledź rozmowę'}
          </Button>
        </div>
      </section>
      <ConfigDetails debate={debate} settings={settings} />
    </>
  )
}

import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, Eye, LoaderCircle, RotateCcw, Sparkles } from 'lucide-react'
import { AgentCard } from '../components/AgentCard'
import { Button, Field, Input, Notice, Select, Textarea } from '../components/ui'
import { api, navigate } from '../api/client'
import { emptyConfig, example, migrateLegacyTraits, DEFAULT_OUTPUT_TOKENS } from '../defaults'
import type { Agent, Config, Debate, Health, Settings } from '../types'

const DRAFT_KEY = 'llm-debate.draft.v6'
function restoreConfig(saved: Config, settings: Settings): Config {
  const clean = { ...saved } as Config & {
    provider?: string
    target_words?: number
    goal?: string
    opening?: string
  }
  if (clean.provider === 'groq' || !Object.hasOwn(settings.models, clean.model)) {
    clean.model = settings.model
  }
  delete clean.provider
  delete clean.target_words
  delete clean.goal
  delete clean.opening
  clean.agents = [...saved.agents]
  for (const [index, agent] of saved.agents.entries()) {
    const restored = { ...agent } as Agent & { reasoning?: boolean }
    delete restored.reasoning
    clean.agents[index] = restored
  }
  return { ...emptyConfig(settings.model), ...clean }
}
function loadDraft(settings: Settings): Config {
  try {
    const current = localStorage.getItem(DRAFT_KEY)
    const v5 = localStorage.getItem('llm-debate.draft.v5')
    const v4 = localStorage.getItem('llm-debate.draft.v4')
    const v3 = localStorage.getItem('llm-debate.draft.v3')
    const previous = localStorage.getItem('llm-debate.draft.v2')
    const saved = JSON.parse(
      current ||
        v5 ||
        v4 ||
        v3 ||
        previous ||
        localStorage.getItem('llm-debate.draft.v1') ||
        'null',
    )
    if (saved?.agents?.length === 2 && saved?.agents[0]?.traits) {
      const restored = restoreConfig(
        current || v5 || v4 ? saved : migrateLegacyTraits(saved),
        settings,
      )
      if (!current) {
        const oldDefaults = v5 ? [768] : [4096]
        if (!v5 && !v4 && !v3) {
          oldDefaults.push(65536)
          if (!previous) oldDefaults.push(1024, 2048)
        }
        for (const agent of restored.agents) {
          if (oldDefaults.includes(agent.max_tokens)) agent.max_tokens = DEFAULT_OUTPUT_TOKENS
        }
      }
      return restored
    }
  } catch {
    /* Storage may be unavailable. */
  }
  return emptyConfig(settings.model)
}

export function NewDebate({
  settings,
  health,
  initial,
  onStarted,
}: {
  settings: Settings
  health: Health
  initial?: Config
  onStarted: () => void
}) {
  const [config, setConfig] = useState<Config>(() =>
    initial ? restoreConfig(initial, settings) : loadDraft(settings),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'start' | 'preview' | null>(null)
  const [preview, setPreview] = useState<{
    agents: string[]
    opening: string
    reply: string
  } | null>(null)
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(config))
    } catch {
      /* Draft saving is optional. */
    }
    setPreview(null)
  }, [config])
  function change<K extends keyof Config>(key: K, value: Config[K]) {
    setConfig((old) => ({ ...old, [key]: value }))
  }
  async function submit(form: HTMLFormElement, action: 'start' | 'preview') {
    if (!form.reportValidity()) return
    setBusy(action)
    setError('')
    try {
      if (action === 'preview') {
        setPreview(await api('/prompts/preview', { method: 'POST', body: JSON.stringify(config) }))
      } else {
        const debate = await api<Debate>('/debates', {
          method: 'POST',
          body: JSON.stringify(config),
        })
        onStarted()
        navigate(`/debate/${debate.id}`)
      }
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="new-page">
      <div className="page-heading">
        <h1>Nowa debata</h1>
      </div>
      {!health.api_key_configured && (
        <Notice>
          Dodaj klucz <code>GEMINI_API_KEY</code> do pliku <code>.env</code> i odtwórz kontener
          przez <code>docker compose up -d --force-recreate</code>, aby prowadzić debaty przez{' '}
          Gemini. Możesz już przygotować konfigurację i obejrzeć instrukcje.
        </Notice>
      )}
      {health.active_debate_id && (
        <Notice>
          Trwa generowanie w innej debacie.{' '}
          <a href={`#/debate/${health.active_debate_id}`}>Przejdź do rozmowy</a>, aby ją wstrzymać
          lub zatrzymać.
        </Notice>
      )}
      <div className="preset-strip">
        <span>
          <Sparkles size={16} /> Zacznij od przykładu
        </span>
        <Button
          variant="ghost"
          size="small"
          onClick={() => setConfig(example('migration', config.model))}
        >
          Polityka migracyjna <ArrowRight size={14} />
        </Button>
        <Button
          variant="ghost"
          size="small"
          onClick={() => setConfig(example('pen', config.model))}
        >
          Spór o długopis <ArrowRight size={14} />
        </Button>
        <Button
          className="reset-button"
          variant="ghost"
          size="small"
          onClick={() => setConfig(emptyConfig(settings.model))}
        >
          <RotateCcw size={14} /> Wyczyść
        </Button>
      </div>
      <form
        id="debate-form"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(event.currentTarget, 'start')
        }}
      >
        <section className="card scenario-card">
          <div className="section-heading">
            <h2>Scenariusz</h2>
          </div>
          <div className="form-grid">
            <Field label="Temat debaty" className="full-width">
              <Input
                required
                maxLength={12000}
                placeholder="Np. czy można pożyczyć cudzą rzecz bez pytania?"
                value={config.topic}
                onChange={(e) => {
                  const topic = e.target.value
                  setConfig((old) => ({
                    ...old,
                    topic,
                    name: Array.from(topic.trim()).slice(0, 160).join(''),
                  }))
                }}
              />
            </Field>
            <Field
              label="Opis debaty"
              hint="Opcjonalne okoliczności znane obu stronom."
              className="full-width"
            >
              <Textarea
                rows={3}
                maxLength={24000}
                placeholder="Opisz okoliczności konfliktu…"
                value={config.context}
                onChange={(e) => change('context', e.target.value)}
              />
            </Field>
          </div>
          <details className="advanced scenario-advanced">
            <summary>
              Ustawienia rozmowy{' '}
              <span>
                {settings.models[config.model]} · do {config.rounds} rund · rozpoczyna{' '}
                {config.first_speaker === 'random' ? 'losowanie' : `agent ${config.first_speaker}`}
              </span>
            </summary>
            <div className="advanced-content form-grid">
              <Field label="Pytanie do rozstrzygnięcia (opcjonalne)" className="full-width">
                <Input
                  maxLength={12000}
                  value={config.question}
                  onChange={(e) => change('question', e.target.value)}
                />
              </Field>
              <Field
                label="Model dla obu agentów"
                className="full-width"
                hint="Wybór obowiązuje przez całą debatę. Każdy model ma własne limity API."
              >
                <Select value={config.model} onChange={(e) => change('model', e.target.value)}>
                  {Object.entries(settings.models).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Rozpoczynający">
                <Select
                  value={config.first_speaker}
                  onChange={(e) =>
                    change('first_speaker', e.target.value as Config['first_speaker'])
                  }
                >
                  <option value="A">Agent A</option>
                  <option value="B">Agent B</option>
                  <option value="random">Losowanie</option>
                </Select>
              </Field>
              <Field
                label="Limit rund"
                hint={`Do ${config.rounds * 2} zapytań API bez ponowień. Rozmowa może skończyć się wcześniej.`}
              >
                <Input
                  type="number"
                  required
                  min={1}
                  max={100}
                  value={config.rounds}
                  onChange={(e) => change('rounds', Number(e.target.value))}
                />
              </Field>
            </div>
          </details>
        </section>
        <div className="section-heading outside-heading">
          <h2>Uczestnicy</h2>
        </div>
        <div className="agents-grid">
          {config.agents.map((agent, index) => (
            <AgentCard
              key={index}
              agent={agent}
              index={index}
              settings={settings}
              onChange={(value) =>
                setConfig((old) => {
                  const agents: Config['agents'] = [...old.agents]
                  agents[index] = value
                  return { ...old, agents }
                })
              }
            />
          ))}
        </div>
        {error && <Notice error>{error}</Notice>}
        {preview && (
          <section className="card preview-card">
            <div className="section-heading">
              <BookOpen size={22} />
              <div>
                <h2>Instrukcje wysyłane do modelu</h2>
                <p>Wersja {settings.prompt_version}. Każdy agent widzi tylko swój profil.</p>
              </div>
            </div>
            {preview.agents.map((prompt, index) => (
              <details key={index}>
                <summary>
                  Agent {'AB'[index]} — {config.agents[index].name}
                </summary>
                <pre>{prompt}</pre>
              </details>
            ))}
            <p className="subtle">Zadanie pierwszej tury: {preview.opening}</p>
            <p className="subtle">Zadanie kolejnych tur: {preview.reply}</p>
          </section>
        )}
        <div className="start-bar">
          <div>
            <strong>Do {config.rounds * 2} wypowiedzi</strong>
            <span>{settings.models[config.model]} · automatyczny zapis</span>
          </div>
          <div className="button-row">
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={(event) => void submit(event.currentTarget.form!, 'preview')}
            >
              {busy === 'preview' ? <LoaderCircle className="spin" size={16} /> : <Eye size={16} />}{' '}
              Podgląd instrukcji
            </Button>
            <Button
              type="submit"
              disabled={busy !== null || !health.api_key_configured || !!health.active_debate_id}
            >
              {busy === 'start' ? (
                <LoaderCircle className="spin" size={16} />
              ) : (
                <ArrowRight size={16} />
              )}{' '}
              Rozpocznij debatę
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}

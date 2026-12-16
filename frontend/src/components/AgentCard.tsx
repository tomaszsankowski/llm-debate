import type { Agent, Settings, Traits } from '../types'
import { MAX_OUTPUT_TOKENS } from '../defaults'
import { Field, Input, Textarea } from './ui'

const traitOptions = [null, 1, 2, 3, 4, 5]

export function AgentCard({
  agent,
  index,
  settings,
  onChange,
}: {
  agent: Agent
  index: number
  settings: Settings
  onChange: (value: Agent) => void
}) {
  function change<K extends keyof Agent>(key: K, value: Agent[K]) {
    onChange({ ...agent, [key]: value })
  }
  return (
    <section className={`card agent-card agent-${index}`}>
      <div className="agent-heading">
        <span className="avatar">{'AB'[index]}</span>
        <h3>Strona {'AB'[index]}</h3>
      </div>
      <div className="agent-fields">
        <Field label={`Nazwa agenta ${'AB'[index]}`} hint="Podpis przy wypowiedziach.">
          <Input
            required
            maxLength={160}
            value={agent.name}
            onChange={(e) => change('name', e.target.value)}
          />
        </Field>
        <Field label="Stanowisko początkowe">
          <Textarea
            required
            maxLength={12000}
            placeholder="Jakiego poglądu broni?"
            value={agent.position}
            onChange={(e) => change('position', e.target.value)}
          />
        </Field>
      </div>
      <details className="advanced">
        <summary>Cechy zachowania</summary>
        <label className="trait-toggle">
          <input
            type="checkbox"
            checked={agent.traits_enabled ?? false}
            onChange={(e) => change('traits_enabled', e.target.checked)}
          />
          Ustaw cechy zachowania
        </label>
        {agent.traits_enabled &&
          (Object.keys(settings.traits) as (keyof Traits)[]).map((key) => {
            const definition = settings.traits[key]
            const value = agent.traits[key] ?? null
            const descriptionId = `trait-${index}-${key}`
            return (
              <fieldset className="trait" key={key} aria-describedby={descriptionId}>
                <legend>{definition.label}</legend>
                <div className="trait-options">
                  {traitOptions.map((option) => (
                    <label className="trait-option" key={option ?? 'skip'}>
                      <input
                        className="sr-only"
                        type="radio"
                        name={`trait-option-${index}-${key}`}
                        checked={value === option}
                        onChange={() => change('traits', { ...agent.traits, [key]: option })}
                      />
                      <span>{option ?? 'Pomiń'}</span>
                    </label>
                  ))}
                </div>
                <p className="trait-description" id={descriptionId}>
                  {value === null
                    ? 'Bez instrukcji dla tej cechy.'
                    : definition.instructions[value - 1]}
                </p>
              </fieldset>
            )
          })}
      </details>
      <details className="advanced">
        <summary>Ustawienia agenta</summary>
        <div className="advanced-content">
          <Field label="Rola (opcjonalna)">
            <Input
              maxLength={12000}
              value={agent.role}
              onChange={(e) => change('role', e.target.value)}
            />
          </Field>
          <Field label="Cel agenta">
            <Textarea
              required
              maxLength={12000}
              rows={2}
              value={agent.goal}
              onChange={(e) => change('goal', e.target.value)}
            />
          </Field>
          <Field label="Dodatkowe instrukcje">
            <Textarea
              maxLength={12000}
              placeholder="Opcjonalne wskazówki dla tej strony…"
              value={agent.instructions}
              onChange={(e) => change('instructions', e.target.value)}
            />
          </Field>
          <Field
            label="Limit generacji (tokeny)"
            hint="Wspólny budżet na wypowiedź i rozumowanie modelu."
          >
            <Input
              type="number"
              min={128}
              max={MAX_OUTPUT_TOKENS}
              required
              value={agent.max_tokens}
              onChange={(e) => change('max_tokens', Number(e.target.value))}
            />
          </Field>
        </div>
      </details>
    </section>
  )
}

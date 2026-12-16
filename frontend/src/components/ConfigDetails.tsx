import type { Debate, Settings, Traits } from '../types'

function Values({ values }: { values: [string, string | number][] }) {
  return (
    <dl className="configuration-values">
      {values
        .filter(([, value]) => value !== '')
        .map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  )
}

export function ConfigDetails({ debate, settings }: { debate: Debate; settings: Settings }) {
  const config = debate.config
  let input = 0
  let output = 0
  for (const { usage } of debate.attempts) {
    input += usage?.prompt_tokens ?? 0
    output += usage?.completion_tokens ?? 0
  }
  return (
    <details className="card config-details">
      <summary>Konfiguracja debaty</summary>
      <Values
        values={[
          ['Dostawca', debate.provider],
          ['Model', settings.models[debate.model] ?? debate.model],
          ['Wersja instrukcji', debate.prompt_version],
          ['Tokeny wejściowe', input ? input.toLocaleString('pl-PL') : ''],
          ['Tokeny wyjściowe z rozumowaniem', output ? output.toLocaleString('pl-PL') : ''],
          [
            'Rozpoczynający',
            `${debate.config.agents[debate.first_agent].name}${config.first_speaker === 'random' ? ' (wylosowano)' : ''}`,
          ],
        ]}
      />
      <details className="config-section">
        <summary>Scenariusz i przebieg</summary>
        <Values
          values={[
            ['Nazwa', config.name],
            ['Temat', config.topic],
            ['Pytanie', config.question],
            ['Opis debaty', config.context],
            ['Limit rund', config.rounds],
          ]}
        />
      </details>
      {config.agents.map((agent, index) => (
        <details key={index} className="config-section">
          <summary>
            Agent {'AB'[index]} — {agent.name}
          </summary>
          <Values
            values={[
              ['Rola', agent.role],
              ['Stanowisko początkowe', agent.position],
              ['Cel', agent.goal],
              ['Dodatkowe instrukcje', agent.instructions],
              ['Limit generacji', `${agent.max_tokens} tokenów`],
              [
                'Cechy zachowania',
                agent.traits_enabled === undefined
                  ? ''
                  : agent.traits_enabled
                    ? 'Włączone'
                    : 'Wyłączone',
              ],
              ...(Object.keys(settings.traits) as (keyof Traits)[])
                .filter(
                  (key) =>
                    agent.traits[key] != null &&
                    (agent.traits_enabled === undefined ||
                      (agent.traits_enabled &&
                        (debate.schema_version !== 1 || agent.traits[key] !== 3))),
                )
                .map((key): [string, string] => [
                  settings.traits[key].label,
                  `${agent.traits[key]}/5`,
                ]),
            ]}
          />
        </details>
      ))}
    </details>
  )
}

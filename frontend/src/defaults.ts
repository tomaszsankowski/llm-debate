import type { Agent, Config } from './types'

export const MAX_OUTPUT_TOKENS = 65536
export const DEFAULT_OUTPUT_TOKENS = 1536

function agent(name: string): Agent {
  return {
    name,
    role: '',
    position: '',
    goal: 'Przekonać rozmówcę do swojego stanowiska.',
    instructions: '',
    traits: {
      escalation: null,
      openness: null,
      reactivity: null,
      risk: null,
      aggression: null,
      dominance: null,
    },
    traits_enabled: false,
    max_tokens: DEFAULT_OUTPUT_TOKENS,
  }
}
export function emptyConfig(model: string): Config {
  return {
    name: 'Nowa debata',
    model,
    topic: '',
    question: '',
    context: '',
    first_speaker: 'A',
    rounds: 10,
    agents: [agent('Agent A'), agent('Agent B')],
  }
}
export function migrateLegacyTraits(config: Config): Config {
  const agents = config.agents.map((agent) => {
    const traits = { ...agent.traits }
    for (const key of Object.keys(traits) as (keyof Agent['traits'])[]) {
      if (traits[key] === 3) traits[key] = null
    }
    return {
      ...agent,
      traits,
      traits_enabled: agent.traits_enabled ?? Object.values(traits).some((value) => value !== null),
    }
  }) as Config['agents']
  return { ...config, agents }
}
export function example(kind: 'migration' | 'pen', model: string): Config {
  const config = emptyConfig(model)
  if (kind === 'migration') {
    config.topic = 'Polityka migracyjna'
    config.question = 'Czy państwo powinno ułatwiać imigrację?'
    config.context =
      'Debata dotyczy fikcyjnego państwa demokratycznego. Rozmawiajcie o zasadach polityki migracyjnej i ich skutkach; nie zakładajcie niepodanych danych statystycznych.'
    Object.assign(config.agents[0], {
      name: 'Zwolennik otwarcia',
      role: 'Osoba opowiadająca się za otwartą polityką migracyjną',
      position: 'Państwo powinno ułatwiać imigrację i wspierać integrację przyjeżdżających osób.',
    })
    Object.assign(config.agents[1], {
      name: 'Zwolennik ograniczeń',
      role: 'Osoba opowiadająca się za ograniczeniem imigracji',
      position:
        'Państwo powinno ograniczać imigrację i ostrożnie oceniać jej koszty społeczne oraz organizacyjne.',
    })
  } else {
    config.topic = 'Spór o pożyczony długopis'
    config.question = 'Czy można pożyczyć rzecz współpracownika bez pytania?'
    config.context =
      'Współpracownik wziął długopis właścicielki z jej biurka bez pytania i oddał go po spotkaniu. Właścicielka w tym czasie potrzebowała długopisu. Wcześniej nie ustalili zasad pożyczania.'
    Object.assign(config.agents[0], {
      name: 'Anna',
      role: 'Właścicielka pożyczonego długopisu',
      position: 'Trzeba pytać przed pożyczeniem mojej rzeczy, nawet na chwilę.',
      goal: 'Przekonać rozmówcę, by pytał przed pożyczeniem rzeczy.',
    })
    Object.assign(config.agents[1], {
      name: 'Bartek',
      role: 'Współpracownik, który pożyczył długopis',
      position: 'Chwilowe pożyczenie zwykłego długopisu w pracy nie wymaga pytania.',
      goal: 'Przekonać rozmówczynię, że krótkie pożyczenie zwykłych rzeczy jest dopuszczalne.',
    })
  }
  config.name = config.topic
  return config
}

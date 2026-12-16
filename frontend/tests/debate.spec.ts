import { expect, test } from '@playwright/test'

test('konfiguracja, SSE, pauza, krok, zapis, eksport i ponowne użycie ustawień', async ({
  page,
}, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await page.getByRole('button', { name: 'Spór o długopis' }).click()
  await expect(page.getByLabel('Opis debaty', { exact: true })).toHaveValue(/Współpracownik/)
  const firstAgent = page.locator('.agent-card').first()
  await firstAgent.getByText('Cechy zachowania', { exact: true }).click()
  const traitsToggle = firstAgent.getByRole('checkbox', { name: 'Ustaw cechy zachowania' })
  await expect(traitsToggle).not.toBeChecked()
  await expect(firstAgent.getByRole('radio')).toHaveCount(0)
  await traitsToggle.check()
  const risk = firstAgent.getByRole('group', { name: 'Tolerancja ryzyka' })
  await expect(risk.getByRole('radio', { name: 'Pomiń', exact: true })).toBeChecked()
  await risk.getByText('3', { exact: true }).click()
  await expect(risk).toContainText('Waż potencjalne korzyści i ryzyko niepewnych konsekwencji.')
  await traitsToggle.uncheck()
  await expect(risk).toHaveCount(0)
  await traitsToggle.check()
  await expect(risk.getByRole('radio', { name: '3', exact: true })).toBeChecked()
  await page.locator('summary').filter({ hasText: 'Ustawienia rozmowy' }).click()
  await expect(page.getByLabel('Cel rozmowy', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Instrukcja otwarcia', { exact: true })).toHaveCount(0)
  await page.getByLabel('Limit rund', { exact: true }).fill('10')
  const model = page.getByLabel('Model dla obu agentów')
  await expect(model).toHaveValue('gemini-3.5-flash-lite')
  await expect(model.locator('option')).toHaveCount(3)
  await model.selectOption('gemini-3.8-flash')
  await page.reload()
  await page.locator('summary').filter({ hasText: 'Ustawienia rozmowy' }).click()
  await expect(model).toHaveValue('gemini-3.8-flash')
  await model.selectOption('gemini-4-hydrogen')
  await expect(page.getByText('Do 20 zapytań API', { exact: false })).toBeVisible()
  await expect(page.locator('.start-bar')).toContainText('Do 20 wypowiedzi')
  await expect(page.getByRole('checkbox', { name: 'Włącz reasoning' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Podgląd instrukcji' }).click()
  await page.locator('.preview-card details').first().locator('summary').click()
  await expect(page.locator('.preview-card pre').first()).toContainText(
    'Rola: Właścicielka pożyczonego długopisu',
  )
  await expect(page.locator('.preview-card pre').first()).toContainText(
    'Waż potencjalne korzyści i ryzyko niepewnych konsekwencji.',
  )
  await expect(page.locator('.preview-card pre').nth(1)).not.toContainText('## Jak reagujesz')
  await expect(page.locator('.preview-card')).toContainText(
    'Zacznij w pierwszej osobie od własnego stanowiska.',
  )
  await expect(page.locator('.preview-card')).toContainText(
    'Odpowiedz bezpośrednio na ostatnią wypowiedź.',
  )
  await page.screenshot({ path: testInfo.outputPath('configuration.png'), fullPage: true })
  await page.getByRole('button', { name: 'Rozpocznij debatę' }).click()
  await expect(page).toHaveURL(/#\/debate\//)
  await expect(page.locator('.draft-message')).toBeVisible()
  await page.getByRole('button', { name: 'Pauza', exact: true }).click()
  await expect(page.locator('.status-badge')).toHaveText('W pauzie')
  await expect(page.getByTestId('public-message')).toHaveCount(1)
  await page.reload()
  await expect(page.getByTestId('public-message')).toHaveCount(1)
  await page.getByRole('button', { name: 'Jedna wypowiedź' }).click()
  await expect(page.locator('.status-badge')).toHaveText('W pauzie')
  await expect(page.getByTestId('public-message')).toHaveCount(2)
  await page.getByRole('button', { name: 'Wznów', exact: true }).click()
  await expect(page.locator('.status-badge')).toHaveText('Zakończona', { timeout: 20000 })
  await expect(page.getByTestId('public-message')).toHaveCount(4)
  await expect(page.locator('.transcript-header')).toContainText('Runda 2 z 10')
  await expect(page.locator('.conversation-status')).toHaveText('Obie strony zakończyły rozmowę.')
  await expect(page.locator('.transcript')).not.toContainText('[Anna, strona A]')
  await expect(page.locator('.transcript')).not.toContainText('[[KONIEC]]')
  await expect(page.getByRole('button', { name: 'Wznów', exact: true })).toBeDisabled()
  await expect(page.getByLabel('Notatki', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Wynik debaty')).toHaveCount(0)
  await expect(page.getByText('Szczegóły generowania', { exact: false })).toHaveCount(0)
  const id = page.url().split('/').at(-1)
  const exported = await page.request.get(`/api/debates/${id}/export`)
  const data = await exported.json()
  expect(data.messages).toHaveLength(4)
  expect(data.attempts).toHaveLength(4)
  expect(data.model).toBe('gemini-4-hydrogen')
  expect(data.config.model).toBe(data.model)
  expect(data.config.agents[0].traits_enabled).toBe(true)
  expect(data.config.agents[0].traits.risk).toBe(3)
  expect(data.config.agents[0].traits.aggression).toBeNull()
  expect(data.config.agents[1].traits_enabled).toBe(false)
  for (const attempt of data.attempts) expect(attempt.request.model).toBe(data.model)
  expect(data.messages[2].content).toBe('Wystarczy, że zapytasz. Dzięki!')
  expect(data.messages[2].end_requested).toBe(true)
  expect(data.attempts[3].end_confirmed).toBe(true)
  expect(data.attempts[0].request.generationConfig.thinkingConfig).toEqual({
    thinkingLevel: 'low',
    includeThoughts: false,
  })
  await page.getByText('Konfiguracja debaty', { exact: true }).click()
  await expect(page.locator('.config-details')).toContainText('Gemini 4 Hydrogen')
  await expect(page.locator('.config-details')).toContainText('1200')
  await expect(page.locator('.config-details')).toContainText('360')
  const transcript = page.locator('.transcript')
  const measureBubbles = () =>
    transcript.evaluate((panel) => {
      const style = getComputedStyle(panel)
      const left = panel.getBoundingClientRect().left + parseFloat(style.paddingLeft)
      const width =
        panel.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const bubbles = [...panel.querySelectorAll('.message-bubble')].map((bubble) => {
        const bounds = bubble.getBoundingClientRect()
        return { width: bounds.width, left: bounds.left, right: bounds.right }
      })
      return { width, left, right: left + width, bubbles }
    })
  const desktop = await measureBubbles()
  for (const bubble of desktop.bubbles) {
    expect(bubble.width).toBeLessThanOrEqual((2 * desktop.width) / 3 + 1)
  }
  expect(desktop.bubbles[0].left).toBeCloseTo(desktop.left, 0)
  expect(desktop.bubbles[1].right).toBeCloseTo(desktop.right, 0)
  expect(desktop.bubbles[2].width).toBeLessThan(desktop.bubbles[0].width)
  await page.screenshot({ path: testInfo.outputPath('conversation.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  const mobile = await measureBubbles()
  expect(mobile.bubbles[0].width).toBeCloseTo(mobile.width * 0.86, 0)
  expect(mobile.bubbles[1].right).toBeCloseTo(mobile.right, 0)
  await page.screenshot({ path: testInfo.outputPath('conversation-mobile.png'), fullPage: true })
  await page.setViewportSize({ width: 1440, height: 1050 })
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Eksport JSON', exact: true }).click()
  expect((await download).suggestedFilename()).toMatch(/^debata-.*\.json$/)
  await page.getByRole('link', { name: 'Historia debat', exact: true }).click()
  await page.getByRole('textbox', { name: 'Wyszukaj debatę' }).fill('długopis')
  await expect(page.getByRole('columnheader', { name: 'Ocena badacza' })).toHaveCount(0)
  await expect(page.locator('.history-table')).toContainText('Gemini 4 Hydrogen')
  await expect(
    page.getByRole('link', { name: 'Spór o pożyczony długopis', exact: true }),
  ).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('history.png'), fullPage: true })
  await page.getByRole('link', { name: 'Spór o pożyczony długopis', exact: true }).click()
  await expect(page.getByTestId('public-message')).toHaveCount(4)
  await page.getByRole('button', { name: 'Użyj tych ustawień' }).click()
  await expect(model).toHaveValue('gemini-4-hydrogen')
  await expect(page.getByLabel('Nazwa agenta A')).toHaveValue('Anna')
  await firstAgent.getByText('Cechy zachowania', { exact: true }).click()
  await expect(risk.getByRole('radio', { name: '3', exact: true })).toBeChecked()
  await expect(page.getByLabel('Temat debaty', { exact: true })).toHaveValue(
    'Spór o pożyczony długopis',
  )
  const otherTab = await page.context().newPage()
  await otherTab.goto(`/#/debate/${id}`)
  await expect(otherTab.getByTestId('public-message')).toHaveCount(4)
  await page.getByRole('link', { name: 'Historia debat', exact: true }).click()
  const remove = page.getByRole('button', { name: 'Usuń: Spór o pożyczony długopis' })
  page.once('dialog', (dialog) => dialog.dismiss())
  await remove.click()
  await expect(remove).toBeVisible()
  expect((await page.request.get(`/api/debates/${id}`)).status()).toBe(200)
  page.once('dialog', (dialog) => dialog.accept())
  await remove.click()
  await expect(remove).toHaveCount(0)
  await expect(otherTab).toHaveURL(/#\/history$/)
  expect((await page.request.get(`/api/debates/${id}`)).status()).toBe(404)
  await page.reload()
  await expect(remove).toHaveCount(0)
  await otherTab.close()
  expect(errors).toEqual([])
})

test('Gemini: zapis modelu, archiwum i ponowne użycie ustawień', async ({ page }) => {
  await page.goto('/')
  await page.waitForFunction(() => localStorage.getItem('llm-debate.draft.v6') !== null)
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('llm-debate.draft.v6')!)
    saved.agents[0].max_tokens = 768
    saved.agents[0].traits.risk = 3
    saved.agents[0].traits_enabled = true
    saved.agents[1].max_tokens = 1024
    localStorage.setItem('llm-debate.draft.v5', JSON.stringify(saved))
    localStorage.removeItem('llm-debate.draft.v6')
  })
  await page.reload()
  const limits = page.getByLabel('Limit generacji (tokeny)', { exact: true })
  await expect(limits.first()).toHaveValue('1536')
  await expect(limits.last()).toHaveValue('1024')
  await page.waitForFunction(() => localStorage.getItem('llm-debate.draft.v6') !== null)
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('llm-debate.draft.v6')!)
    saved.agents[0].max_tokens = 65536
    saved.agents[0].reasoning = true
    localStorage.setItem('llm-debate.draft.v2', JSON.stringify(saved))
    localStorage.removeItem('llm-debate.draft.v4')
    localStorage.removeItem('llm-debate.draft.v5')
    localStorage.removeItem('llm-debate.draft.v6')
  })
  await page.reload()
  await expect(limits.first()).toHaveValue('1536')
  await expect(limits.last()).toHaveValue('1024')
  await page.getByRole('button', { name: 'Spór o długopis' }).click()
  await expect(page.getByLabel('Dostawca i model', { exact: true })).toHaveCount(0)
  await page.locator('summary').filter({ hasText: 'Ustawienia rozmowy' }).click()
  await page.getByLabel('Limit rund', { exact: true }).fill('1')
  const agentA = page.locator('.agent-card').first()
  await agentA.getByText('Ustawienia agenta', { exact: true }).click()
  await expect(agentA.getByLabel('Limit generacji (tokeny)', { exact: true })).toHaveValue('1536')
  await page.getByRole('button', { name: 'Rozpocznij debatę' }).click()
  await expect(page.locator('.status-badge')).toHaveText('Zakończona', { timeout: 20000 })
  const id = page.url().split('/').at(-1)
  const data = await (await page.request.get(`/api/debates/${id}/export`)).json()
  expect(data.provider).toBe('gemini')
  expect(data.model).toBe('gemini-3.5-flash-lite')
  expect(data.messages).toHaveLength(2)
  expect(data.attempts[0].request.generationConfig.maxOutputTokens).toBe(1536)
  expect(data.attempts[0].request.generationConfig.thinkingConfig.includeThoughts).toBe(false)
  expect(data.attempts[1].request.generationConfig.thinkingConfig.includeThoughts).toBe(false)
  expect(data.attempts[0].request.systemInstruction.parts[0].text).toContain(
    'Rola: Właścicielka pożyczonego długopisu',
  )
  const archive = {
    ...data,
    provider: 'groq',
    model: 'old-model',
    status: 'paused',
    config: {
      ...data.config,
      provider: 'groq',
      model: 'old-model',
      target_words: 100,
      agents: [
        { ...data.config.agents[0], reasoning: true, max_tokens: 4096 },
        data.config.agents[1],
      ],
    },
  }
  await page.route(`**/api/debates/${id}`, (route) => route.fulfill({ json: archive }))
  await page.route(`**/api/debates/${id}/events`, (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body: `event: snapshot\ndata: ${JSON.stringify(archive)}\n\n`,
    }),
  )
  await page.reload()
  await expect(page.getByText('To zapis z nieobsługiwanego', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Wznów', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Jedna wypowiedź' })).toBeDisabled()
  await page.getByRole('button', { name: 'Użyj tych ustawień' }).click()
  await expect(page.getByLabel('Model dla obu agentów')).toHaveValue('gemini-3.5-flash-lite')
  await expect(limits.first()).toHaveValue('4096')
  await expect(page.getByLabel('Dostawca i model', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Rozpocznij debatę' }).click()
  await expect(page).toHaveURL(/#\/debate\//)
  await page.getByRole('button', { name: 'Zatrzymaj', exact: true }).click()
  await expect(page.locator('.status-badge')).toHaveText('Zatrzymana')
})

test('do nowej debaty wystarczą temat i dwa stanowiska', async ({ page }) => {
  await page.goto('/')
  const topic = 'Czy parking przy szkole powinien być płatny?'
  await expect(page.getByRole('textbox')).toHaveCount(6)
  const nameA = page.getByLabel('Nazwa agenta A', { exact: true })
  const nameB = page.getByLabel('Nazwa agenta B', { exact: true })
  await expect(nameA).toBeVisible()
  await expect(nameB).toBeVisible()
  await expect(nameA).toHaveValue('Agent A')
  await expect(nameB).toHaveValue('Agent B')
  await nameA.fill('Zwolenniczka bezpłatnego parkingu')
  await nameB.fill('Miś Paddington')
  await expect(page.getByLabel('Nazwa debaty', { exact: true })).toHaveCount(0)
  await page.getByLabel('Temat debaty').fill(topic)
  const positions = page.getByLabel('Stanowisko początkowe')
  await positions.first().fill('Parking powinien być bezpłatny.')
  await positions.last().fill('Chcę wprowadzić opłaty.')
  await page.reload()
  await expect(nameA).toHaveValue('Zwolenniczka bezpłatnego parkingu')
  await expect(page.getByLabel('Temat debaty')).toHaveValue(topic)
  await page.getByRole('button', { name: 'Podgląd instrukcji' }).click()
  await page.locator('.preview-card summary').first().click()
  const prompt = page.locator('.preview-card pre').first()
  await expect(prompt).toContainText(topic)
  await expect(prompt).not.toContainText('Zwolenniczka bezpłatnego parkingu')
  await expect(prompt).not.toContainText('Miś Paddington')
  await expect(page.locator('.preview-card summary').last()).toContainText('Miś Paddington')
  await expect(prompt).not.toContainText('Pytanie:')
  await expect(prompt).not.toContainText('Rola:')
  await page.getByRole('button', { name: 'Rozpocznij debatę' }).click()
  await expect(page.getByRole('heading', { name: topic, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Zatrzymaj', exact: true }).click()
  await expect(page.locator('.status-badge')).toHaveText('Zatrzymana')
  await page.getByRole('link', { name: 'Historia debat', exact: true }).click()
  await expect(page.getByRole('link', { name: topic, exact: true })).toBeVisible()
})

test('brak klucza oraz formularz na małym ekranie', async ({ page }, testInfo) => {
  await page.route('**/api/health', (route) =>
    route.fulfill({
      json: {
        api_key_configured: false,
        active_debate_id: null,
      },
    }),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Rozpocznij debatę' })).toBeDisabled()
  await expect(page.getByText('Dodaj klucz', { exact: false })).toBeVisible()
  await expect(page.getByText('GEMINI_API_KEY', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rozpocznij debatę' })).toBeDisabled()
  await page.getByRole('button', { name: 'Polityka migracyjna' }).click()
  await page.getByRole('button', { name: 'Podgląd instrukcji' }).click()
  await expect(page.getByRole('heading', { name: 'Instrukcje wysyłane do modelu' })).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  )
  expect(overflow).toBe(false)
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true })
})

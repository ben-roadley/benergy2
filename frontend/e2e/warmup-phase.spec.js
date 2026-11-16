import { test, expect } from '@playwright/test'

const workout = {
  id: 987, name: 'Warm-up test', description: '',
  exercises: [{
    id: 1, order: 1, exercise_definition: { name: 'Pushups' },
    rest_time_after: 60, sets_of_reps: [{ id: 1, order: 1, nb_reps: 8 }],
  }],
}

test('workout management and warm-up work without AI requests', async ({ page }) => {
  const suggestionRequests = []
  page.on('request', (request) => {
    if (request.url().includes('warmup-suggestions')) suggestionRequests.push(request.url())
  })
  await page.addInitScript(() => localStorage.setItem('benergy-access-token', 'synthetic-test-token'))
  await page.route('**/session/', (route) => route.fulfill({
    json: { isAuthenticated: true, user: { id: 987, username: 'browser-test' } },
  }))
  await page.route(/\/workouts\/$/, (route) => route.fulfill({ json: [workout] }))
  await page.route('**/workouts/987/', (route) => route.fulfill({ json: workout }))

  await page.goto('/workouts/manage')
  await expect(page.getByRole('button', { name: 'Warm-up test', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Refresh warm-up/ })).toHaveCount(0)
  await page.goto('/workout/987')
  await expect(page.locator('.phase-label')).toHaveText('Warm up')
  await expect(page.locator('.timer-display')).toHaveText('0:01', { timeout: 5000 })
  await expect(page.locator('.suggestions-section')).toHaveCount(0)
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await expect(page.locator('h2.exercise-name')).toHaveText('Pushups')
  expect(suggestionRequests).toEqual([])
})

// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { shallowMount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '@/App.vue'
import { useAuthStore } from '@/stores/auth'
import { submitWorkoutResults } from '@/services/workout'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/services/workout', () => ({
  fetchWorkout: vi.fn(), submitWorkoutResults: vi.fn(),
}))

function queueResults() {
  localStorage.setItem('benergy-pending-results', JSON.stringify([{
    user_id: 1, ts: 1000, payload: { workout_id: 7, results: [] },
  }]))
}

describe('application result recovery', () => {
  let wrapper

  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.resetAllMocks()
    submitWorkoutResults.mockResolvedValue({})
  })

  afterEach(() => wrapper?.unmount())

  function mountApp() {
    wrapper = shallowMount(App, {
      global: {
        stubs: {
          RouterView: true,
          Message: { template: '<div><slot /></div>' },
        },
      },
    })
  }

  it('replays pending sessions on authenticated application startup', async () => {
    useAuthStore().user = { id: 1 }
    queueResults()
    mountApp()
    await flushPromises()
    expect(submitWorkoutResults).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('benergy-pending-results')).toBeNull()
  })

  it('waits for login before replaying sessions', async () => {
    queueResults()
    mountApp()
    await flushPromises()
    expect(submitWorkoutResults).not.toHaveBeenCalled()
    useAuthStore().user = { id: 1 }
    await flushPromises()
    expect(submitWorkoutResults).toHaveBeenCalledTimes(1)
  })

  it('replays pending results when connectivity returns', async () => {
    useAuthStore().user = { id: 1 }
    mountApp()
    await flushPromises()
    queueResults()
    window.dispatchEvent(new Event('online'))
    await flushPromises()
    expect(submitWorkoutResults).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('benergy-pending-results')).toBeNull()
  })

  it('shows that failed uploads remain on this device', async () => {
    useAuthStore().user = { id: 1 }
    queueResults()
    submitWorkoutResults.mockRejectedValue({
      response: { status: 400, data: { detail: 'Please check your results.' } },
    })
    mountApp()
    await flushPromises()
    expect(wrapper.text()).toContain('waiting to upload')
    expect(wrapper.text()).toContain('Please check your results.')
    expect(localStorage.getItem('benergy-pending-results')).not.toBeNull()
  })
})

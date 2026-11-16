// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import api, { installAuthInterceptor } from '../api'

describe('api (axios instance)', () => {
  it('does not use cookie-based authentication or CSRF defaults', () => {
    expect(api.defaults.withCredentials).not.toBe(true)
    expect(api.defaults.xsrfCookieName).not.toBe('csrftoken')
    expect(api.defaults.xsrfHeaderName).not.toBe('X-CSRFToken')
  })

  describe('expired authentication', () => {
    beforeEach(() => {
      setActivePinia(createPinia())
      localStorage.clear()
    })

    async function rejectRequest(status, url, routeName = 'workout') {
      const router = {
        currentRoute: { value: { name: routeName, fullPath: '/workout/7' } },
        replace: vi.fn(),
      }
      const id = installAuthInterceptor(router)
      const error = { response: { status }, config: { url } }
      try {
        await expect(api.interceptors.response.handlers[id].rejected(error)).rejects.toBe(error)
      } finally {
        api.interceptors.response.eject(id)
      }
      return router
    }

    it('clears expired credentials and redirects without deleting workout data', async () => {
      const auth = useAuthStore()
      auth.user = { id: 1 }
      auth.token = 'expired'
      localStorage.setItem('benergy-access-token', 'expired')
      localStorage.setItem('benergy-active-workout', '{"workout":{"id":7}}')
      localStorage.setItem('benergy-pending-results', '[{"payload":{}}]')
      const router = await rejectRequest(401, '/workouts/results/')
      expect(auth.isAuthenticated).toBe(false)
      expect(localStorage.getItem('benergy-access-token')).toBeNull()
      expect(localStorage.getItem('benergy-active-workout')).not.toBeNull()
      expect(localStorage.getItem('benergy-pending-results')).not.toBeNull()
      expect(router.replace).toHaveBeenCalledWith({
        name: 'login', query: { redirect: '/workout/7' },
      })
    })

    it('does not redirect for bad login credentials or other server failures', async () => {
      expect((await rejectRequest(401, '/token/')).replace).not.toHaveBeenCalled()
      expect((await rejectRequest(503, '/workouts/')).replace).not.toHaveBeenCalled()
    })
  })

  it('has a request interceptor for bearer authentication', () => {
    const handlers = api.interceptors.request.handlers.filter(Boolean)
    expect(handlers).toHaveLength(1)
  })
})

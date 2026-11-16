// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import LoginView from '@/components/LoginView.vue'

const router = vi.hoisted(() => ({
  push: vi.fn(), currentRoute: { value: { query: {} } },
}))
vi.mock('vue-router', () => ({ useRouter: () => router }))

function mountLogin() {
  const auth = useAuthStore()
  vi.spyOn(auth, 'login').mockResolvedValue()
  const wrapper = shallowMount(LoginView, {
    global: {
      stubs: {
        Card: { template: '<div><slot name="content" /></div>' },
        Message: { template: '<div><slot /></div>' },
      },
    },
  })
  return { wrapper, auth }
}

describe('LoginView regressions', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    router.currentRoute.value.query = {}
    router.push.mockClear()
  })

  it('displays the backend login error detail', async () => {
    const { wrapper, auth } = mountLogin()
    auth.login.mockRejectedValue({
      response: { data: { detail: 'Incorrect username or password' } },
    })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Incorrect username or password')
  })

  it('returns to the interrupted workout after logging in', async () => {
    router.currentRoute.value.query = { redirect: '/workout/7' }
    const { wrapper } = mountLogin()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(router.push).toHaveBeenCalledWith('/workout/7')
  })

  it('does not redirect to an external URL supplied in the query', async () => {
    router.currentRoute.value.query = { redirect: '//example.com' }
    const { wrapper } = mountLogin()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(router.push).toHaveBeenCalledWith('/')
  })
})

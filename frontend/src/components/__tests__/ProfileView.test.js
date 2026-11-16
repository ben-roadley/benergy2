// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ProfileView from '@/components/ProfileView.vue'
import { useProfileStore } from '@/stores/profile'

vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }))
vi.mock('primevue/useconfirm', () => ({ useConfirm: () => ({ require: vi.fn() }) }))

function mountProfile() {
  const store = useProfileStore()
  vi.spyOn(store, 'fetchProfile').mockResolvedValue()
  vi.spyOn(store, 'fetchOptions').mockResolvedValue()
  vi.spyOn(store, 'saveProfile').mockResolvedValue()
  store.profile = { date_of_birth: '1990-01-15', display_name: 'Showcase' }
  const wrapper = shallowMount(ProfileView, {
    global: {
      stubs: {
        Message: { template: '<div><slot /></div>' },
        DatePicker: {
          name: 'DatePicker',
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template: '<input />',
        },
      },
    },
  })
  return { wrapper, store }
}

describe('ProfileView regressions', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('loads the API birthday as a local date and saves a selected day unchanged', async () => {
    const { wrapper, store } = mountProfile()
    await flushPromises()
    const picker = wrapper.findComponent({ name: 'DatePicker' })
    const loadedDate = picker.props('modelValue')
    expect(loadedDate.getDate()).toBe(15)
    expect(loadedDate.getHours()).toBe(0)
    picker.vm.$emit('update:modelValue', new Date(1992, 1, 29))
    await wrapper.findAllComponents({ name: 'Button' })[0].trigger('click')
    expect(store.saveProfile).toHaveBeenCalledWith(expect.objectContaining({
      date_of_birth: '1992-02-29',
    }))
  })

  it('renders FastAPI field validation messages in the form', async () => {
    const { wrapper, store } = mountProfile()
    store.saveProfile.mockRejectedValue({
      response: { data: { detail: [{ loc: ['body', 'height_cm'], msg: 'Invalid height' }] } },
    })
    await flushPromises()
    await wrapper.findAllComponents({ name: 'Button' })[0].trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('height cm: Invalid height')
    expect(wrapper.text()).not.toContain('[object Object]')
  })
})

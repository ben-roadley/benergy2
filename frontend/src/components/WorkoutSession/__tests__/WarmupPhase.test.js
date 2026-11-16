// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import WarmupPhase from '../WarmupPhase.vue'
import { useWorkoutStore } from '@/stores/workout'
import * as workoutService from '@/services/workout'

describe('warm-up phase', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useWorkoutStore().workout = {
      id: 1, name: 'Workout', exercises: [{}],
    }
  })

  it('displays the workout and elapsed timer, and allows starting', async () => {
    const wrapper = shallowMount(WarmupPhase, { props: { timer: 65 } })
    expect(wrapper.text()).toContain('Workout')
    expect(wrapper.text()).toContain('Warm up')
    expect(wrapper.text()).toContain('1:05')
    await wrapper.findComponent({ name: 'Button' }).trigger('click')
    expect(wrapper.emitted('start')).toHaveLength(1)
  })

  it('does not request suggestions or show provider controls', () => {
    const fetch = vi.spyOn(workoutService, 'fetchWorkout')
    const wrapper = shallowMount(WarmupPhase, { props: { timer: 0 } })
    expect(wrapper.find('.suggestions-section').exists()).toBe(false)
    expect(wrapper.findAllComponents({ name: 'Button' })).toHaveLength(1)
    expect(fetch).not.toHaveBeenCalled()
    fetch.mockRestore()
  })
})

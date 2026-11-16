// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import WorkoutManagementView from '../WorkoutManagementView.vue'
import { fetchWorkouts } from '@/services/workout'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/services/workout', () => ({ fetchWorkouts: vi.fn() }))

describe('workout management', () => {
  let wrapper

  beforeEach(() => {
    vi.resetAllMocks()
    fetchWorkouts.mockResolvedValue([{ id: 1, name: 'Upper body' }])
  })

  afterEach(() => wrapper?.unmount())

  it('lists workouts and opens the editor without AI refresh controls', async () => {
    wrapper = shallowMount(WorkoutManagementView)
    await flushPromises()
    const buttons = wrapper.findAllComponents({ name: 'Button' })
    expect(buttons.map((button) => button.attributes('label'))).toEqual([
      'Upper body', 'Create new workout',
    ])
    await buttons[0].trigger('click')
    expect(push).toHaveBeenCalledWith('/workouts/1/edit')
    expect(fetchWorkouts).toHaveBeenCalledOnce()
  })

  it('offers creation when there are no workouts', async () => {
    fetchWorkouts.mockResolvedValue([])
    wrapper = shallowMount(WorkoutManagementView)
    await flushPromises()
    expect(wrapper.text()).toContain('No workouts yet.')
    await wrapper.findComponent({ name: 'Button' }).trigger('click')
    expect(push).toHaveBeenCalledWith('/workouts/new')
  })

  it('reports list failures instead of showing an empty list', async () => {
    fetchWorkouts.mockRejectedValue(new Error('Network unavailable'))
    wrapper = shallowMount(WorkoutManagementView)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not load workouts')
    expect(wrapper.text()).not.toContain('No workouts yet.')
  })
})

import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { fetchWorkout, submitWorkoutResults } from '@/services/workout'
import { apiErrorMessage } from '@/services/apiErrors'
import { useAuthStore } from '@/stores/auth'

export const PHASE = {
  WARMUP: 'warmup',
  EXERCISE: 'exercise',
  LOG_REPS: 'logReps',
  REST: 'rest',
  COMPLETE: 'complete',
}

const STORAGE_KEY = 'benergy-active-workout'
const QUEUE_KEY = 'benergy-pending-results'

export const useWorkoutStore = defineStore('workout', () => {
  const auth = useAuthStore()
  const workout = ref(null)
  const phase = ref(PHASE.WARMUP)
  const currentStepIndex = ref(0)
  const results = ref([]) // { exerciseName, exerciseOrder, setOrder, totalSets, targetReps, targetWeight, actualReps, actualWeight }
  const warmupElapsed = ref(0)
  const restRemaining = ref(0)
  const submissionId = ref(null)
  const completedAt = ref(null)
  const pendingResults = ref([])
  const sendingResults = ref(false)
  const submissionError = ref(null)
  let pendingRequest = null

  const pendingCount = computed(() => pendingResults.value.filter(
    (entry) => entry.user_id == null || entry.user_id === auth.user?.id,
  ).length)

  /**
   * Flatten a workout's exercises/sets into a linear sequence of steps.
   * @param {object|null} w
   * @returns {Array<object>}
   */
  function flattenWorkout(w) {
    if (!w || !w.exercises) return []
    const steps = []
    for (const exercise of w.exercises) {
      for (const set of exercise.sets_of_reps) {
        const step = {
          exerciseName: exercise.exercise_definition?.name ?? exercise.exercise_name,
          exerciseOrder: exercise.order,
          setOrder: set.order,
          totalSets: exercise.sets_of_reps.length,
          restTimeAfter: exercise.rest_time_after,
          // canonical names
          targetReps: set.nb_reps,
          targetWeight: set.weight,
        }
        if (set.id != null) step.setId = set.id
        steps.push(step)
      }
    }
    return steps
  }

  // Flatten all sets into a linear sequence of steps
  const allSteps = computed(() => flattenWorkout(workout.value))

  const currentStep = computed(() => allSteps.value[currentStepIndex.value])
  const isLastStep = computed(() => currentStepIndex.value >= allSteps.value.length - 1)
  const isActive = computed(() => workout.value !== null && phase.value !== PHASE.COMPLETE)

  const groupedResults = computed(() => {
    const groups = {}
    for (const r of results.value) {
      if (!groups[r.exerciseName]) groups[r.exerciseName] = []
      groups[r.exerciseName].push(r)
    }
    return groups
  })

  // Persistence
  /**
   * Persist current store state to localStorage.
   * @returns {void}
   */
  function save() {
    const state = {
      workout: workout.value,
      phase: phase.value,
      currentStepIndex: currentStepIndex.value,
      results: results.value,
      warmupElapsed: warmupElapsed.value,
      restRemaining: restRemaining.value,
      submissionId: submissionId.value,
      completedAt: completedAt.value,
      user_id: auth.user?.id,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }

  /**
   * Load saved store state from localStorage.
   * @returns {boolean} True if state was loaded, false if nothing or on error.
   */
  function loadSaved() {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return false
    try {
      const state = JSON.parse(raw)
      workout.value = state.workout
      phase.value = state.phase
      currentStepIndex.value = state.currentStepIndex
      results.value = state.results
      warmupElapsed.value = state.warmupElapsed ?? 0
      restRemaining.value = state.restRemaining ?? 0
      submissionId.value = state.submissionId ?? null
      completedAt.value = state.completedAt ?? null
      return true
    } catch {
      localStorage.removeItem(STORAGE_KEY)
      return false
    }
  }

  /**
   * Remove persisted store state from localStorage.
   * @returns {void}
   */
  function clearSaved() {
    localStorage.removeItem(STORAGE_KEY)
  }

  // Actions
  /**
   * Fetch a workout and initialise the session state.
   * @param {number} workoutId - ID of the workout to fetch.
   * @returns {Promise<object>} Resolves with the fetched workout.
   * @throws {Error} Rethrows errors from `fetchWorkout` so callers can handle them.
   */
  async function startWorkout(workoutId) {
    workout.value = await fetchWorkout(workoutId)
    phase.value = PHASE.WARMUP
    currentStepIndex.value = 0
    results.value = []
    warmupElapsed.value = 0
    restRemaining.value = 0
    submissionId.value = crypto.randomUUID()
    completedAt.value = null
    save()
    return workout.value
  }

  /**
   * End the warmup phase and enter exercise phase.
   * @returns {void}
   */
  function endWarmup() {
    phase.value = PHASE.EXERCISE
    save()
  }

  /**
   * Enter the logging phase where the user records actual reps.
   * @returns {void}
   */
  function enterLogReps() {
    phase.value = PHASE.LOG_REPS
    save()
  }

  /**
   * Record actual reps/weight for the current step and move to the next phase.
   * - If this was the last step, marks the session complete and submits results.
   * - Otherwise enters the rest phase and initializes rest timer.
   * @param {number} actualReps - Number of reps performed.
   * @param {number|null} actualWeight - Weight used (kg) or null.
   * @returns {Promise<void>|void}
   */
  function confirmReps(actualReps, actualWeight) {
    if (phase.value === PHASE.COMPLETE) return sendResults()
    results.value.push({
      ...currentStep.value,
      actualReps,
      actualWeight,
    })

    if (isLastStep.value) {
      phase.value = PHASE.COMPLETE
      completedAt.value = new Date().toISOString()
      return sendResults()
    } else {
      restRemaining.value = currentStep.value.restTimeAfter
      phase.value = PHASE.REST
      save()
    }
  }

  /**
   * Advance to the next step index and set phase to exercise.
   * @returns {void}
   */
  function advanceToNextStep() {
    currentStepIndex.value++
    phase.value = PHASE.EXERCISE
    save()
  }

  /**
   * Abandon the current session and clear in-memory and persisted state.
   * @returns {void}
   */
  function abandon() {
    workout.value = null
    phase.value = PHASE.WARMUP
    currentStepIndex.value = 0
    results.value = []
    submissionId.value = null
    completedAt.value = null
    clearSaved()
  }

  function readPendingResults() {
    const raw = localStorage.getItem(QUEUE_KEY)
    const queue = raw ? JSON.parse(raw) : []
    if (!Array.isArray(queue) || queue.some(
      (entry) => !entry?.payload?.workout_id || !Array.isArray(entry.payload.results),
    )) {
      throw new Error('Stored workout results could not be read. They have not been deleted.')
    }
    // Older queued sessions did not include an idempotency key or completion time.
    return queue.map((entry) => ({
      ...entry,
      user_id: entry.user_id ?? auth.user?.id,
      payload: {
        ...entry.payload,
        submission_id: entry.payload.submission_id ?? crypto.randomUUID(),
        completed_at: entry.payload.completed_at ?? new Date(entry.ts ?? Date.now()).toISOString(),
      },
    }))
  }

  function persistPendingResults(queue) {
    if (queue.length) {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(queue))
    } else {
      localStorage.removeItem(QUEUE_KEY)
    }
    pendingResults.value = queue
  }

  function enqueueCompletedResults(state) {
    const queue = readPendingResults()
    const id = state.submissionId ?? crypto.randomUUID()
    if (!queue.some((entry) => entry.payload.submission_id === id)) {
      queue.push({
        user_id: state.user_id ?? auth.user?.id,
        ts: Date.now(),
        payload: {
          workout_id: state.workout.id,
          submission_id: id,
          completed_at: state.completedAt ?? new Date().toISOString(),
          results: state.results.map((r) => ({
            set_of_reps: r.setId,
            exercise_order: r.exerciseOrder,
            set_order: r.setOrder,
            nb_reps_target: r.targetReps,
            nb_reps_actual: r.actualReps,
            weight_actual: r.actualWeight ?? null,
            weight_target: r.targetWeight ?? null,
          })),
        },
      })
    }
    persistPendingResults(queue)
  }

  async function sendResults() {
    try {
      submissionId.value ??= crypto.randomUUID()
      completedAt.value ??= new Date().toISOString()
      save()
      enqueueCompletedResults({
        workout: workout.value,
        results: results.value,
        submissionId: submissionId.value,
        completedAt: completedAt.value,
      })
      clearSaved()
    } catch (error) {
      submissionError.value = `Could not save your results locally: ${error.message}. Keep this page open and retry.`
      return
    }
    await retryPendingResults()
  }

  function retryPendingResults() {
    if (pendingRequest) return pendingRequest
    pendingRequest = flushPendingResults().finally(() => {
      pendingRequest = null
    })
    return pendingRequest
  }

  async function flushPendingResults() {
    sendingResults.value = true
    submissionError.value = null
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const state = JSON.parse(saved)
        if (state.phase === PHASE.COMPLETE) {
          enqueueCompletedResults(state)
          clearSaved()
        }
      }
      persistPendingResults(readPendingResults())
      for (const entry of [...pendingResults.value]) {
        if (entry.user_id != null && entry.user_id !== auth.user?.id) continue
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await submitWorkoutResults(entry.payload)
            break
          } catch (error) {
            const status = error.response?.status
            if (attempt === 2 || (status >= 400 && status < 500)) throw error
            await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
          }
        }
        persistPendingResults(readPendingResults().filter(
          (pending) => pending.payload.submission_id !== entry.payload.submission_id,
        ))
      }
    } catch (error) {
      submissionError.value = apiErrorMessage(
        error,
        error instanceof SyntaxError
          ? 'Stored workout results could not be read. They have not been deleted.'
          : error.message || 'Upload failed. Your results remain on this device. Sign in again or retry.',
      )
    } finally {
      sendingResults.value = false
    }
  }

  return {
    // State
    workout,
    phase,
    currentStepIndex,
    results,
    warmupElapsed,
    restRemaining,
    pendingCount,
    sendingResults,
    submissionError,
    // Computed
    allSteps,
    currentStep,
    isLastStep,
    isActive,
    groupedResults,
    // Actions
    startWorkout,
    endWarmup,
    enterLogReps,
    confirmReps,
    advanceToNextStep,
    abandon,
    loadSaved,
    save,
    clearSaved,
    sendResults,
    retryPendingResults,
  }
})

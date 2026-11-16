<template>
  <div class="phase-section">
    <h1 class="workout-title">{{ ws.workout.name }}</h1>
    <p class="phase-label">Warm up</p>
    <div class="timer-display">{{ formatTime(timer) }}</div>
    <Button label="Go" size="large" class="action-btn" @click="$emit('start')" />
  </div>
</template>

<script setup>
import Button from 'primevue/button'
import { useWorkoutStore } from '@/stores/workout'
import { formatTime } from './utils'
import './session.css'

defineProps({ timer: { type: Number, required: true } })
defineEmits(['start'])

const ws = useWorkoutStore()
</script>

<style scoped>
.workout-title {
  font-size: 1.5rem;
  font-weight: 700;
}

.timer-display {
  font-size: 3.75rem;
  font-family: ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
}
</style>

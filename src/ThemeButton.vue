<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'

const theme = ref(document.documentElement.dataset.theme || 'system')
const positions = ['light', 'system', 'dark']
const nextSide = ref(theme.value === 'light' ? 'dark' : 'light')
const nextTheme = computed(() => theme.value === 'system' ? nextSide.value : 'system')
const themeHint = computed(() => `Theme is ${theme.value}. Switch to ${nextTheme.value}.`)
const labels = { system: 'Default', light: 'Light mode', dark: 'Dark mode' }
const message = ref('')
const track = ref(null)
const dragPosition = ref(null)
const previewTheme = computed(() => dragPosition.value === null
  ? theme.value : positions[Math.round(dragPosition.value * 2)])
let messageTimer
let drag
let suppressClick = false

watch(theme, (choice) => {
  if (choice === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = choice

  try {
    if (choice === 'system') localStorage.removeItem('production-order-theme')
    else localStorage.setItem('production-order-theme', choice)
  } catch {
    // The selection still applies for this visit.
  }
})

function selectTheme(mode) {
  if (mode === theme.value) return
  theme.value = mode
  if (mode !== 'system') nextSide.value = mode === 'light' ? 'dark' : 'light'
  message.value = labels[mode]
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => { message.value = '' }, 2500)
}

function clickTheme(event) {
  if (event.detail > 0 && suppressClick) return
  selectTheme(nextTheme.value)
}

function stepTheme(direction) {
  const mode = positions[positions.indexOf(theme.value) + direction]
  if (mode) selectTheme(mode)
}

function startDrag(event) {
  if (!event.isPrimary || event.button !== 0) return
  suppressClick = false
  drag = {
    id: event.pointerId,
    startX: event.clientX,
    startPosition: positions.indexOf(theme.value) / 2,
    travel: Number.parseFloat(getComputedStyle(track.value).getPropertyValue('--thumb-travel')),
  }
  event.currentTarget.setPointerCapture(event.pointerId)
}

function moveThumb(event) {
  if (drag?.id !== event.pointerId) return
  const distance = event.clientX - drag.startX
  if (dragPosition.value === null && Math.abs(distance) < 4) return
  dragPosition.value = Math.max(0, Math.min(1, drag.startPosition + distance / drag.travel))
}

function clearDrag(event) {
  if (drag?.id !== event.pointerId) return
  drag = undefined
  dragPosition.value = null
}

function finishDrag(event) {
  if (drag?.id !== event.pointerId) return
  moveThumb(event)
  if (dragPosition.value !== null) {
    suppressClick = true
    selectTheme(previewTheme.value)
  }
  clearDrag(event)
}

onUnmounted(() => clearTimeout(messageTimer))
</script>

<template>
  <div class="theme-control">
    <button type="button" class="theme-button" :aria-label="themeHint" @click="clickTheme"
      @pointerdown="startDrag" @pointermove="moveThumb" @pointerup="finishDrag"
      @pointercancel="clearDrag" @lostpointercapture="clearDrag"
      @keydown.left.prevent="stepTheme(-1)" @keydown.right.prevent="stepTheme(1)">
      <span ref="track" class="theme-track" :data-position="previewTheme"
        :data-dragging="dragPosition !== null ? '' : undefined"
        :style="{ '--drag-position': dragPosition }" aria-hidden="true">
        <span class="theme-thumb">
          <svg v-if="previewTheme === 'system'" class="theme-system" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="13" rx="2" />
            <path d="M12 17v4m-4 0h8" />
          </svg>
        </span>
        <svg v-if="previewTheme === 'light'" class="theme-sun" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2m0 15v2m9.5-9.5h-2m-15 0h-2m16.2-6.7-1.4 1.4M6.7 17.3l-1.4 1.4m13.4 0-1.4-1.4M6.7 6.7 5.3 5.3" />
        </svg>
        <svg v-else-if="previewTheme === 'dark'" class="theme-moon" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="1.75" stroke-linejoin="round">
          <path d="M20.7 14.2A8.8 8.8 0 0 1 9.8 3.3a8.8 8.8 0 1 0 10.9 10.9Z" />
        </svg>
      </span>
    </button>
    <span class="theme-message" role="status">{{ message }}</span>
  </div>
</template>

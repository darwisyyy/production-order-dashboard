<script setup>
defineProps({ name: { type: String, required: true } })
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path v-if="name === 'edit'" d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm9.5-9.5 4 4" />
    <path v-else-if="name === 'history'" d="M3 12a9 9 0 1 1 2.7 6.4M3 5v7h7m2-5v5l3 2" />
    <path v-else-if="name === 'delete'" d="M4 7h16m-11 0V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
  </svg>
</template>

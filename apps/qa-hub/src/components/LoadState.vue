<script setup lang="ts">
defineProps<{ loading: boolean; error: string; empty: boolean }>()
</script>

<template>
  <p
    v-if="loading"
    role="status"
    class="notice"
  >
    데이터를 불러오는 중입니다.
  </p>
  <p
    v-else-if="error"
    role="alert"
    class="notice"
  >
    {{ error }}
  </p>
  <p
    v-else-if="empty"
    class="notice"
  >
    아직 등록된 데이터가 없습니다.
  </p>
  <slot v-else />
</template>

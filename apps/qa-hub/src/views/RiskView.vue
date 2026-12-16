<script setup lang="ts">
import { computed } from 'vue'
import LoadState from '../components/LoadState.vue'
import { useCollection } from '../data/firestore'

const { rows, loading, error } = useCollection('riskAreas')
const areas = computed(() => [...rows.value].sort((a, b) => a.order - b.order))
</script>

<template>
  <h2 class="page-title">
    위험 영역 프로필
  </h2>
  <p class="muted">
    이번 변경이 닿는 영역의 과거 결함 이력과 테스트 전략입니다. 모든 수치는 가상입니다.
  </p>
  <LoadState
    :loading="loading"
    :error="error"
    :empty="!rows.length"
  >
    <section
      v-for="area in areas"
      :key="area.id"
      class="section risk-area"
    >
      <h3>{{ area.area }}</h3>
      <dl class="metadata">
        <div><dt>이력 요약</dt><dd>{{ area.history }}</dd></div><div><dt>테스트 전략</dt><dd>{{ area.strategy }}</dd></div>
      </dl>
    </section>
  </LoadState>
</template>

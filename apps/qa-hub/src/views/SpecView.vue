<script setup lang="ts">
import { computed } from 'vue'
import LoadState from '../components/LoadState.vue'
import { useCollection } from '../data/firestore'

const { rows, loading, error } = useCollection('specs')
const spec = computed(() => rows.value.find(item => item.id === 'lumi-v1.2'))
const fields = [
  { key: 'requirements', label: '요건' }, { key: 'constraints', label: '제약' },
  { key: 'exceptions', label: '예외' }, { key: 'decisions', label: '결정' },
  { key: 'openQuestions', label: '미결' }, { key: 'changes', label: '변경점' },
] as const
</script>

<template>
  <h2 class="page-title">
    기획서 요약
  </h2>
  <LoadState
    :loading="loading"
    :error="error"
    :empty="!spec"
  >
    <article
      v-if="spec"
      class="detail"
    >
      <h3>{{ spec.title }}</h3>
      <section
        v-for="field in fields"
        :key="field.key"
        class="section"
      >
        <h4>{{ field.label }}</h4><ul>
          <li
            v-for="item in spec[field.key]"
            :key="item"
          >
            {{ item }}
          </li>
        </ul>
      </section>
    </article>
  </LoadState>
</template>

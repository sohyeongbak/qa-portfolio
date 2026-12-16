<script setup lang="ts">
import { computed } from 'vue'
import LoadState from '../components/LoadState.vue'
import { useCollection } from '../data/firestore'
import { countResults, resultLabels } from '../data/results'

const { rows: sprints, loading: sprintLoading, error: sprintError } = useCollection('sprints')
const { rows: requirements, loading: requirementLoading, error: requirementError } = useCollection('requirements')
const { rows: checks, loading: checkLoading, error: checkError } = useCollection('checks')
const sprint = computed(() => sprints.value.find(item => item.id === '2027-S03'))
const groups = computed(() => requirements.value
  .filter(item => item.sprintId === sprint.value?.id)
  .sort((a, b) => a.order - b.order)
  .map(requirement => {
    const items = checks.value.filter(check => check.requirementId === requirement.id).sort((a, b) => a.order - b.order)
    return { ...requirement, items, counts: countResults(items) }
  }))
const totals = computed(() => countResults(groups.value.flatMap(group => group.items)))
</script>

<template>
  <h2 class="page-title">
    스프린트 검증 현황
  </h2>
  <LoadState
    :loading="sprintLoading || requirementLoading || checkLoading"
    :error="sprintError || requirementError || checkError"
    :empty="!sprint"
  >
    <template v-if="sprint">
      <section
        class="summary"
        aria-label="업무 요약"
      >
        <h3>{{ sprint.title }}</h3>
        <dl class="metadata">
          <div><dt>담당</dt><dd>{{ sprint.owner }} 외 {{ sprint.contributors.length }}명 ({{ sprint.contributors.join(', ') }})</dd></div>
          <div><dt>기간</dt><dd>{{ sprint.period }}</dd></div>
          <div><dt>상태</dt><dd>{{ sprint.status }}</dd></div>
        </dl>
        <p class="counts">
          통과 {{ totals.pass }} · 실패 {{ totals.fail }} · 이월 {{ totals.carryover }} · 진행 중 {{ totals.in_progress }}
        </p>
      </section>
      <section
        v-for="group in groups"
        :key="group.id"
        class="section"
      >
        <div class="section-heading">
          <h3>요건 {{ group.id }}. {{ group.title }}</h3>
          <p class="muted">
            통과 {{ group.counts.pass }} · 실패 {{ group.counts.fail }} · 이월 {{ group.counts.carryover }} · 진행 중 {{ group.counts.in_progress }}
          </p>
        </div>
        <div class="table-scroll">
          <table>
            <caption class="sr-only">
              요건 {{ group.id }} 체크항목
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  체크항목
                </th><th scope="col">
                  결과
                </th><th scope="col">
                  결함
                </th><th scope="col">
                  비고
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="check in group.items"
                :key="check.id"
                data-testid="check-row"
                :data-result="check.result"
              >
                <td>{{ check.content }}</td><td class="nowrap">
                  {{ resultLabels[check.result] }}
                </td>
                <td class="nowrap">
                  <RouterLink
                    v-if="check.defectKey"
                    :to="`/defects/${check.defectKey}`"
                  >{{ check.defectKey }}</RouterLink><span v-else>—</span>
                </td>
                <td>{{ check.note || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </LoadState>
</template>

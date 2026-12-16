<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import LoadState from '../components/LoadState.vue'
import { useCollection } from '../data/firestore'

const route = useRoute()
const { rows, loading, error } = useCollection('defects')
const defects = computed(() => [...rows.value].sort((a, b) => a.id.localeCompare(b.id)))
const selected = computed(() => rows.value.find(item => item.id === route.params.key))
const drafts = computed(() => [...(selected.value?.drafts ?? [])].sort((a, b) => a.version - b.version))
</script>

<template>
  <h2 class="page-title">
    결함 기록
  </h2>
  <LoadState
    :loading="loading"
    :error="error"
    :empty="!rows.length"
  >
    <template v-if="route.params.key">
      <RouterLink
        to="/defects"
        class="back-link"
      >결함 목록</RouterLink>
      <article
        v-if="selected"
        class="detail"
      >
        <h3>{{ selected.id }} · {{ selected.title }}</h3>
        <p class="muted">
          요건 {{ selected.requirementId }} · {{ selected.status }}
        </p>
        <h4 class="section-heading">
          초안 및 리뷰 이력
        </h4>
        <ol class="timeline">
          <li
            v-for="draft in drafts"
            :key="draft.version"
          >
            <article
              data-testid="draft-version"
              :data-version="draft.version"
            >
              <h4>{{ draft.version }}차 초안 · {{ draft.title }}</h4>
              <p class="preserve-lines">
                {{ draft.body }}
              </p>
            </article>
            <div
              class="review"
              data-testid="review-verdict"
              :data-verdict="draft.review.verdict"
            >
              <p><strong>{{ draft.review.verdict === 'rejected' ? '리뷰 반려' : '승인' }}</strong> · {{ draft.review.reviewer }}</p>
              <p>{{ draft.review.comment }}</p>
            </div>
          </li>
        </ol>
      </article>
      <p
        v-else
        class="notice"
      >
        해당 결함을 찾을 수 없습니다.
      </p>
    </template>
    <div
      v-else
      class="table-scroll"
    >
      <table>
        <caption class="sr-only">
          결함 목록
        </caption>
        <thead>
          <tr>
            <th scope="col">
              결함 키
            </th><th scope="col">
              제목
            </th><th scope="col">
              요건
            </th><th scope="col">
              상태
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in defects"
            :key="item.id"
            data-testid="defect-row"
          >
            <td class="nowrap">
              <RouterLink :to="`/defects/${item.id}`">{{ item.id }}</RouterLink>
            </td><td>{{ item.title }}</td><td>{{ item.requirementId }}</td><td>{{ item.status }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </LoadState>
</template>

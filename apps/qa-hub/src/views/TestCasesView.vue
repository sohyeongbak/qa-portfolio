<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import LoadState from '../components/LoadState.vue'
import { useCollection } from '../data/firestore'

const route = useRoute()
const { rows, loading, error } = useCollection('testCases')
const cases = computed(() => [...rows.value].sort((a, b) => a.id.localeCompare(b.id)))
const selected = computed(() => rows.value.find(item => item.id === route.params.id))
</script>

<template>
  <h2 class="page-title">
    테스트 케이스
  </h2>
  <LoadState
    :loading="loading"
    :error="error"
    :empty="!rows.length"
  >
    <template v-if="route.params.id">
      <RouterLink
        to="/testcases"
        class="back-link"
      >테스트 케이스 목록</RouterLink>
      <article
        v-if="selected"
        class="detail"
      >
        <h3>{{ selected.id }} · {{ selected.title }}</h3>
        <p class="muted">
          연결 요건 {{ selected.requirementId }}
        </p>
        <section class="section">
          <h4>사전 조건</h4><ul>
            <li
              v-for="condition in selected.preconditions"
              :key="condition"
            >
              {{ condition }}
            </li>
          </ul>
        </section>
        <section class="section">
          <h4>절차</h4><ol>
            <li
              v-for="step in selected.steps"
              :key="step"
            >
              {{ step }}
            </li>
          </ol>
        </section>
        <section class="section">
          <h4>기대 결과</h4><p>{{ selected.expectedResult }}</p>
        </section>
        <section class="section">
          <h4>연결 결함</h4><ul>
            <li
              v-for="key in selected.defectKeys"
              :key="key"
            >
              <RouterLink :to="`/defects/${key}`">{{ key }}</RouterLink>
            </li>
          </ul>
        </section>
      </article>
      <p
        v-else
        class="notice"
      >
        해당 테스트 케이스를 찾을 수 없습니다.
      </p>
    </template>
    <div
      v-else
      class="table-scroll"
    >
      <table>
        <caption class="sr-only">
          테스트 케이스 목록
        </caption>
        <thead>
          <tr>
            <th scope="col">
              번호
            </th><th scope="col">
              제목
            </th><th scope="col">
              요건
            </th><th scope="col">
              연결 결함
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in cases"
            :key="item.id"
          >
            <td class="nowrap">
              <RouterLink :to="`/testcases/${item.id}`">{{ item.id }}</RouterLink>
            </td><td>{{ item.title }}</td><td>{{ item.requirementId }}</td><td>
              <RouterLink
                v-for="key in item.defectKeys"
                :key="key"
                :to="`/defects/${key}`"
              >{{ key }}</RouterLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </LoadState>
</template>

<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { user } from '../auth'
import { isRunSummary, resolveReportUrl, type RunSummary } from '../data/runs'

const summary = shallowRef<RunSummary | null>(null)
const loading = ref(false)
const error = ref('')
const base = new URL(import.meta.env.BASE_URL, window.location.href)
const reportHref = (value: string | null | undefined) => resolveReportUrl(value, base.href)

watch(user, async (account, _previous, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  summary.value = null
  error.value = ''
  loading.value = false
  if (!account) return
  loading.value = true
  try {
    const response = await fetch(new URL('runs/latest.json', base), { signal: controller.signal })
    if (response.status === 404) return
    if (!response.ok) throw new Error('실행 기록 응답 오류')
    const data: unknown = await response.json()
    if (!isRunSummary(data)) throw new Error('실행 기록 형식 오류')
    if (!controller.signal.aborted && user.value?.uid === account.uid) summary.value = data
  } catch {
    if (!controller.signal.aborted) error.value = '실행 기록을 불러오지 못했습니다. 연결 상태와 기록 형식을 확인해 주세요.'
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <h2 class="page-title">
    자동화 실행 결과
  </h2>
  <p
    v-if="loading"
    role="status"
    class="notice"
  >
    실행 기록을 불러오는 중입니다.
  </p>
  <p
    v-else-if="error"
    role="alert"
    class="notice"
  >
    {{ error }}
  </p>
  <article
    v-else-if="summary"
    data-testid="runs-summary"
    class="detail"
  >
    <dl class="metadata">
      <div><dt>생성 시각</dt><dd>{{ summary.generatedAt }}</dd></div>
      <div>
        <dt>커밋</dt><dd class="preserve-lines">
          {{ summary.commit }}
        </dd>
      </div>
    </dl>
    <a
      v-if="reportHref(summary.runUrl)"
      :href="reportHref(summary.runUrl)"
      target="_blank"
      rel="noopener noreferrer"
    >실행 기록 열기</a>
    <section class="section">
      <h3>안정 버전</h3>
      <p>통과 {{ summary.stable.passed }} · 실패 {{ summary.stable.failed }} · 전체 {{ summary.stable.total }}</p>
      <a
        v-if="reportHref(summary.stable.reportUrl)"
        :href="reportHref(summary.stable.reportUrl)"
        target="_blank"
        rel="noopener noreferrer"
      >안정 버전 리포트</a>
    </section>
    <section class="section">
      <h3>결함 주입 버전</h3>
      <p v-if="!summary.rc">실행 안 됨</p>
      <template v-else>
      <p>예상 {{ summary.rc.expected.length }}건 · 탐지 {{ summary.rc.caught.length }}건 · 미탐지 {{ summary.rc.missed.length }}건 · 예상 밖 실패 {{ summary.rc.unexpectedFailures.length }}건</p>
      <dl class="run-details">
        <dt>예상 결함</dt><dd>{{ summary.rc.expected.join(' · ') || '없음' }}</dd>
        <dt>탐지한 결함</dt><dd>
          <template
            v-for="(key, index) in summary.rc.caught"
            :key="key"
          >
            <span v-if="index"> · </span><RouterLink :to="`/defects/${key}`">{{ key }}</RouterLink>
          </template><span v-if="!summary.rc.caught.length">없음</span>
        </dd>
        <dt>미탐지 결함</dt><dd>{{ summary.rc.missed.join(' · ') || '없음' }}</dd>
        <dt>예상 밖 실패</dt><dd>{{ summary.rc.unexpectedFailures.join(' · ') || '없음' }}</dd>
      </dl>
      <a
        v-if="reportHref(summary.rc.reportUrl)"
        :href="reportHref(summary.rc.reportUrl)"
        target="_blank"
        rel="noopener noreferrer"
      >결함 주입 버전 리포트</a>
      </template>
    </section>
  </article>
  <p
    v-else
    class="notice"
  >
    아직 실행 기록이 없습니다
  </p>
</template>

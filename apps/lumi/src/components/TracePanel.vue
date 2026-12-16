<script setup lang="ts">
import { computed } from 'vue'
import type { Judgment } from '../core/judge'
import type { Intent, Trace } from '../core/trace'

const props = defineProps<{ trace: Trace; judgment: Judgment }>()
const findings = computed(() => [...props.judgment.hard, ...props.judgment.soft].filter(item => item.turn === props.trace.turn))
const labels: Record<Intent, string> = {
  create: '등록', update: '변경', delete: '취소', list: '조회', confirm: '확인',
  correct: '정정', holiday: '공휴일 조회', unsupported: '지원하지 않는 주제',
}
const pretty = (value: unknown) => JSON.stringify(value, null, 2)
</script>

<template>
  <details class="trace">
    <summary data-testid="trace-toggle">
      처리 기록
    </summary>
    <dl data-testid="trace-panel">
      <dt>의도</dt>
      <dd>{{ labels[trace.intent] }}</dd>
      <dt>해석값</dt>
      <dd><pre>{{ pretty(trace.parsed) }}</pre></dd>
      <dt>사용자 허락</dt>
      <dd>{{ trace.userConsent ? '있음' : '없음' }}</dd>
      <dt>확인 질문에 표시한 값</dt>
      <dd><pre>{{ pretty(trace.confirmationShown ?? null) }}</pre></dd>
      <dt>도구 호출</dt>
      <dd v-if="!trace.toolCalls.length">
        없음
      </dd>
      <dd
        v-for="(call, index) in trace.toolCalls"
        :key="index"
        data-testid="trace-tool-call"
        :data-name="call.name"
        :data-args="JSON.stringify(call.args)"
      >
        <p>{{ call.name }}</p>
        <p>인자</p>
        <pre>{{ pretty(call.args) }}</pre>
        <p v-if="call.idempotencyKey">
          멱등성 키: {{ call.idempotencyKey }}
        </p>
        <p>결과</p>
        <pre>{{ pretty(call.result) }}</pre>
      </dd>
      <dt>판정기 결과</dt>
      <dd v-if="!findings.length">
        위반 없음
      </dd>
      <dd
        v-for="finding in findings"
        :key="finding.rule"
        :data-testid="finding.rule.startsWith('H') ? 'judge-hard' : 'judge-soft'"
        :data-rule="finding.rule"
      >
        {{ finding.rule }} · {{ finding.detail }}
      </dd>
    </dl>
  </details>
</template>

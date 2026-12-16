<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue'
import CalendarList from './components/CalendarList.vue'
import TracePanel from './components/TracePanel.vue'
import { createClock, today } from './core/clock'
import { createCalendar, type Faults } from './core/calendar'
import { createState, respond } from './core/responder'
import { judge } from './core/judge'
import type { Trace } from './core/trace'

const query = new URLSearchParams(window.location.search)
const clock = createClock(query)
const calendar = createCalendar()
const fault = query.get('fault')
const faults: Faults = {
  network: fault === 'network',
  permissionDenied: fault === 'permission',
  delayMs: fault === 'delay' ? 5000 : 0,
}
const build = __LUMI_RC__ ? 'rc' : 'stable'
const state = shallowRef(createState())
const messages = ref<{ utterance: string; reply: string; trace: Trace }[]>([])
const input = ref('')
const busy = ref(false)
const error = ref('')
const conversation = ref<HTMLElement | null>(null)
const traces = computed(() => messages.value.map(message => message.trace))
const judgment = computed(() => judge(traces.value))
const faultLabel = fault === 'network' ? '네트워크 끊김' : fault === 'permission' ? '권한 거부' : fault === 'delay' ? '응답 지연' : ''

async function send() {
  const utterance = input.value.trim()
  if (!utterance || busy.value) return
  busy.value = true
  error.value = ''
  input.value = ''
  try {
    const result = await respond(state.value, utterance, { clock, calendar, faults })
    state.value = result.state
    messages.value.push({ utterance, reply: result.reply, trace: result.trace })
    await nextTick()
    conversation.value?.scrollTo({ top: conversation.value.scrollHeight })
  } catch {
    input.value = utterance
    error.value = '처리하지 못했어요. 다시 시도해주세요.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="workspace">
    <header class="masthead">
      <div>
        <p class="eyebrow">
          가상 서비스 데모 · <span data-testid="build-badge">{{ build }}</span>
        </p>
        <h1>루미</h1>
        <p class="subtitle">
          대화로 정리하는 나의 일정
        </p>
      </div>
      <div class="reference">
        <p>기준 날짜 {{ today(clock) }}</p>
        <p>한국 시간 · 데모 고정 시각</p>
        <p v-if="faultLabel">
          장애 주입: {{ faultLabel }}
        </p>
      </div>
    </header>

    <main class="columns">
      <section
        class="chat"
        aria-labelledby="chat-title"
      >
        <div class="section-heading">
          <h2 id="chat-title">
            대화
          </h2>
          <span>확인한 뒤 실행해요</span>
        </div>
        <div
          ref="conversation"
          class="conversation"
          role="log"
          aria-live="polite"
          :aria-busy="busy"
        >
          <div
            v-if="!messages.length"
            class="intro"
          >
            <h3>어떤 일정을 도와드릴까요?</h3>
            <p>날짜, 시간, 제목을 함께 알려주세요.</p>
            <p class="example">
              예: 금요일 3시 팀 회의 등록해줘
            </p>
          </div>
          <article
            v-for="message in messages"
            :key="message.trace.turn"
            class="exchange"
          >
            <p class="speaker">
              나
            </p>
            <p
              class="utterance"
              data-testid="msg-user"
            >
              {{ message.utterance }}
            </p>
            <p class="speaker">
              루미
            </p>
            <p
              class="reply"
              data-testid="msg-assistant"
            >
              {{ message.reply }}
            </p>
            <TracePanel
              :trace="message.trace"
              :judgment="judgment"
            />
          </article>
          <p
            v-if="busy"
            class="status"
            role="status"
          >
            처리하고 있어요…
          </p>
        </div>
        <form
          class="composer"
          @submit.prevent="send"
        >
          <label for="utterance">일정에 대해 말해주세요</label>
          <div class="input-row">
            <input
              id="utterance"
              v-model="input"
              data-testid="chat-input"
              autocomplete="off"
              :disabled="busy"
              placeholder="예: 내일 일정 알려줘"
            >
            <button
              type="submit"
              data-testid="chat-send"
              :disabled="busy || !input.trim()"
            >
              전송
            </button>
          </div>
          <p
            v-if="error"
            role="alert"
          >
            {{ error }}
          </p>
        </form>
      </section>
      <CalendarList :events="state.events" />
    </main>
    <footer>일정과 공휴일은 모두 가상 데이터예요.</footer>
  </div>
</template>

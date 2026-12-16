<script setup lang="ts">
import { signInWithEmailAndPassword } from 'firebase/auth'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { demoAccount, loginErrorMessage } from '../auth'
import { auth } from '../firebase'

const router = useRouter()
const email = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

async function login(demo = false) {
  if (busy.value) return
  if (demo) {
    email.value = demoAccount.email
    password.value = demoAccount.password
  }
  error.value = ''
  if (!email.value.trim() || !password.value) {
    error.value = '이메일과 비밀번호를 입력해 주세요.'
    return
  }
  busy.value = true
  try {
    await signInWithEmailAndPassword(auth, email.value.trim(), password.value)
    await router.replace('/sprint')
  } catch (cause) {
    error.value = loginErrorMessage(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    class="login-panel"
    aria-labelledby="login-title"
  >
    <h2 id="login-title">
      검증 기록 둘러보기
    </h2>
    <p class="muted">
      읽기 전용 데모 계정입니다. 모든 데이터는 가상입니다.
    </p>
    <form
      novalidate
      @submit.prevent="login()"
    >
      <label for="email">이메일</label>
      <input
        id="email"
        v-model="email"
        data-testid="login-email"
        type="email"
        autocomplete="username"
        required
        :disabled="busy"
      >
      <label for="password">비밀번호</label>
      <input
        id="password"
        v-model="password"
        data-testid="login-password"
        type="password"
        autocomplete="current-password"
        required
        :disabled="busy"
      >
      <p
        v-if="error"
        data-testid="login-error"
        role="alert"
        class="login-error"
      >
        {{ error }}
      </p>
      <div class="actions">
        <button
          data-testid="login-submit"
          type="submit"
          :disabled="busy"
        >
          {{ busy ? '로그인 중…' : '로그인' }}
        </button>
        <button
          data-testid="login-demo"
          type="button"
          class="secondary"
          :disabled="busy"
          @click="login(true)"
        >
          데모 계정으로 로그인
        </button>
      </div>
    </form>
    <p class="demo-credentials">
      공개 데모 계정<br>{{ demoAccount.email }} / {{ demoAccount.password }}
    </p>
  </section>
</template>

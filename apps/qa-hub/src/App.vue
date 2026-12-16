<script setup lang="ts">
import { signOut } from 'firebase/auth'
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { user } from './auth'
import { auth } from './firebase'

const route = useRoute()
const router = useRouter()
const logoutError = ref('')
const loggingOut = ref(false)
const navigation = [
  { path: '/sprint', id: 'sprint', label: '스프린트' },
  { path: '/testcases', id: 'testcases', label: '테스트 케이스' },
  { path: '/defects', id: 'defects', label: '결함' },
  { path: '/spec', id: 'spec', label: '기획서' },
  { path: '/risk', id: 'risk', label: '위험 영역' },
  { path: '/runs', id: 'runs', label: '실행 결과' },
]

watch(user, (account) => {
  if (!account && route.name !== 'login') void router.replace('/login')
})

function focusMain() {
  document.getElementById('main-content')?.focus()
}

async function logout() {
  loggingOut.value = true
  logoutError.value = ''
  try {
    await signOut(auth)
    await router.replace('/login')
  } catch {
    logoutError.value = '로그아웃하지 못했습니다. 다시 시도해 주세요.'
  } finally {
    loggingOut.value = false
  }
}
</script>

<template>
  <div class="workspace">
    <a
      href="#main-content"
      class="skip-link"
      @click.prevent="focusMain"
    >본문으로 이동</a>
    <header class="masthead">
      <div>
        <h1>루미 검증 기록</h1><p class="subtitle">
          대화형 일정 등록 v1.2
        </p>
      </div>
      <div
        v-if="user"
        class="account"
      >
        <p>{{ user.email }}</p>
        <div class="account-actions">
          <span>읽기 전용</span><button
            data-testid="logout"
            class="secondary"
            :disabled="loggingOut"
            @click="logout"
          >
            로그아웃
          </button>
        </div>
      </div>
    </header>
    <p
      v-if="logoutError"
      role="alert"
    >
      {{ logoutError }}
    </p>
    <nav
      v-if="user"
      aria-label="주요 메뉴"
    >
      <RouterLink
        v-for="item in navigation"
        :key="item.id"
        :to="item.path"
        :data-testid="`nav-${item.id}`"
        :class="{ active: route.path === item.path || route.path.startsWith(`${item.path}/`) }"
      >{{ item.label }}</RouterLink>
    </nav>
    <main
      id="main-content"
      tabindex="-1"
    >
      <RouterView />
    </main>
    <footer>모든 서비스·기능·결함·인물·수치는 가상입니다. 이 화면은 읽기 전용입니다.</footer>
  </div>
</template>

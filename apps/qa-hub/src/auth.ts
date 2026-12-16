import { onAuthStateChanged, type User } from 'firebase/auth'
import { readonly, shallowRef } from 'vue'
import { auth } from './firebase'

export const demoAccount = { email: 'demo@qa-portfolio.dev', password: 'lumi-demo-2027' }
const currentUser = shallowRef<User | null>(null)
export const user = readonly(currentUser)

export const authReady = new Promise<void>((resolve) => {
  onAuthStateChanged(auth, (value) => {
    currentUser.value = value
    resolve()
  }, () => {
    currentUser.value = null
    resolve()
  })
})

export function loginErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : ''
  switch (code) {
    case 'auth/invalid-email': return '이메일 형식을 확인해 주세요.'
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password': return '이메일 또는 비밀번호가 올바르지 않습니다.'
    case 'auth/too-many-requests': return '로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.'
    case 'auth/network-request-failed': return '네트워크 연결을 확인한 후 다시 시도해 주세요.'
    default: return '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }
}

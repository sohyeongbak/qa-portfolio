import { collection, getDocs } from 'firebase/firestore'
import { ref, shallowRef, watch } from 'vue'
import { user } from '../auth'
import { db } from '../firebase'
import type { CollectionData } from './seed'

export type DocumentRow<T> = T & { id: string }

export function useCollection<K extends keyof CollectionData>(name: K) {
  const rows = shallowRef<DocumentRow<CollectionData[K]>[]>([])
  const loading = ref(false)
  const error = ref('')
  watch(user, async (account, _previous, onCleanup) => {
    let active = true
    onCleanup(() => { active = false })
    rows.value = []
    error.value = ''
    loading.value = false
    if (!account) return
    loading.value = true
    try {
      const snapshot = await getDocs(collection(db, name))
      if (active && user.value?.uid === account.uid) {
        rows.value = snapshot.docs.map(document => ({ ...document.data(), id: document.id }) as DocumentRow<CollectionData[K]>)
      }
    } catch {
      if (active) error.value = '데이터를 불러오지 못했습니다. 연결 상태를 확인해 주세요.'
    } finally {
      if (active) loading.value = false
    }
  }, { immediate: true })
  return { rows, loading, error }
}

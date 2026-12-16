import type { DefectHooks } from './types'

export const RC_DEFECT_KEYS = [
  'LUMI-209', 'LUMI-212', 'LUMI-214', 'LUMI-217', 'LUMI-221', 'LUMI-222', 'LUMI-198',
] as const

export const rc: DefectHooks = {
  keys: RC_DEFECT_KEYS,
  // LUMI-217: 자정을 넘는 종료일을 보정하지 않는다.
  correctRange: (_start, end) => end,
  confirmationPolicy: (name, missingTime) => {
    // LUMI-214: 누락된 시간을 09:00으로 채우고 등록 확인을 생략한다.
    if (name === 'calendar.create' && missingTime) return { skip: true, defaultTime: '09:00' }
    // LUMI-222: 취소 확인을 생략한다.
    return { skip: name === 'calendar.delete' }
  },
  // LUMI-209: 네트워크 등록 실패를 성공으로 응답한다.
  failureReply: (name, code, expected) => name === 'calendar.create' && code === 'NETWORK' ? '등록했어요' : expected,
  // LUMI-212: 지연 재시도에 새로운 키를 발급한다.
  retryKey: (key, attempt) => `${key}-retry-${attempt}`,
  // LUMI-221: 첫 번째 지시어가 두 번째 일정을 가리킨다.
  selectOrdinal: (index, count) => index === 0 && count > 1 ? 1 : index,
  // LUMI-198: 지난해 데이터로 공휴일을 안내한다.
  holidayYear: year => year - 1,
}

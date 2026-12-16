import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import App from '../../apps/lumi/src/App.vue'

// jsdom에 scrollTo가 없어 빈 함수로 대신한다.
beforeAll(() => {
  if (!Element.prototype.scrollTo) {
    Object.defineProperty(Element.prototype, 'scrollTo', { value: () => {}, configurable: true })
  }
})

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

async function send(target: VueWrapper, utterance: string) {
  await target.get('#utterance').setValue(utterance)
  await target.get('form').trigger('submit')
  await flushPromises()
}

describe('App (jsdom)', () => {
  it('처음에는 한국어 안내와 빈 캘린더를 보여준다', () => {
    wrapper = mount(App)
    expect(wrapper.text()).toContain('어떤 일정을 도와드릴까요?')
    expect(wrapper.text()).toContain('가상 서비스 데모 · stable')
    expect(wrapper.text()).toContain('등록된 일정이 없어요.')
    expect(wrapper.find('.event-list').exists()).toBe(false)
  })

  it('등록 발화는 확인 질문을, "응"은 캘린더 등록과 처리 기록을 만든다', async () => {
    wrapper = mount(App, { attachTo: document.body })

    await send(wrapper, '금요일 3시 팀 회의 등록해줘')
    const conversation = wrapper.get('.conversation').text()
    expect(conversation).toContain('금요일 3시 팀 회의 등록해줘')
    expect(conversation).toContain('1월 22일(금) 오후 3:00')
    expect(conversation).toContain('팀 회의')
    expect(wrapper.find('.event-list').exists()).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    await send(wrapper, '응')
    expect(wrapper.findAll('.reply').at(-1)!.text()).toBe('등록했어요')
    const calendar = wrapper.get('.event-list')
    expect(calendar.text()).toContain('팀 회의')
    expect(calendar.text()).toContain('1월 22일(금) 오후 3:00')
    expect(wrapper.get('aside.calendar').text()).toContain('1건')

    const traces = wrapper.findAll('details.trace')
    expect(traces).toHaveLength(2)
    expect(traces[1]!.get('summary').text()).toBe('처리 기록')
    ;(traces[1]!.element as HTMLDetailsElement).open = true
    await wrapper.vm.$nextTick()
    const record = traces[1]!.text()
    expect(record).toContain('calendar.create')
    expect(record).toContain('"title": "팀 회의"')
    expect(record).toContain('"start": "2027-01-22T15:00+09:00"')
    expect(record).toContain('위반 없음')
    expect(traces[0]!.text()).toContain('없음')
  })

  it('입력창이 비어 있으면 전송할 수 없다', async () => {
    wrapper = mount(App)
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await wrapper.get('#utterance').setValue('내일 일정 알려줘')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })
})

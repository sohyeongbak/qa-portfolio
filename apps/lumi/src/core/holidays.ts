import { today, type Clock } from './clock'

export interface HolidayData {
  dataAsOf: string
  year: number
  items: { date: string; name: string; substitute: boolean }[]
}

// 데모 시나리오를 재현하기 위해 가상 공휴일을 사용한다.
export const HOLIDAYS: Readonly<Record<number, HolidayData>> = {
  2027: {
    dataAsOf: '2027-01-18', year: 2027,
    items: [
      { date: '2027-01-01', name: '새해 휴일', substitute: false },
      { date: '2027-02-06', name: '봄맞이 휴일', substitute: false },
      { date: '2027-02-08', name: '봄맞이 대체공휴일', substitute: true },
    ],
  },
  2026: {
    dataAsOf: '2026-01-18', year: 2026,
    items: [{ date: '2026-02-07', name: '봄맞이 휴일', substitute: false }],
  },
}

export function getHolidays(clock: Clock, selectYear: (year: number) => number = year => year): HolidayData {
  const year = selectYear(Number(today(clock).slice(0, 4)))
  const data = HOLIDAYS[year] ?? { dataAsOf: `${year}-01-01`, year, items: [] }
  return { ...data, items: data.items.map(item => ({ ...item })) }
}

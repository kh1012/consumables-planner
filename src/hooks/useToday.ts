import { useEffect, useState } from 'react'
import { todayISO } from '../lib/date'

/** 오늘 날짜. 자정을 넘기거나 앱을 다시 열면 새 날짜로 바뀐다 */
export function useToday(): string {
  const [today, setToday] = useState(todayISO)

  useEffect(() => {
    const check = () => setToday((prev) => {
      const next = todayISO()
      return next === prev ? prev : next
    })
    const timer = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
    }
  }, [])

  return today
}

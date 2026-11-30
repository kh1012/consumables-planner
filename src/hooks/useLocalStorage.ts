import { useCallback, useSyncExternalStore } from 'react'
import { readValue, type StorageCodec, subscribe, writeValue } from '../lib/localStore'

type SetValue<T> = (next: T | ((prev: T) => T)) => void

/**
 * LocalStorage 값 하나를 상태처럼 쓴다. 같은 키를 쓰는 컴포넌트끼리 값이 함께 바뀐다.
 * fallback 과 codec 은 모듈 상수로 넘긴다(렌더마다 새로 만들지 않는다).
 */
export function useLocalStorage<T>(
  key: string,
  fallback: T,
  codec: StorageCodec<T>,
): readonly [T, SetValue<T>, () => void] {
  const value = useSyncExternalStore(
    useCallback((listener: () => void) => subscribe(key, listener), [key]),
    () => readValue(key, fallback, codec),
    () => fallback,
  )

  const setValue = useCallback<SetValue<T>>(
    (next) => {
      const prev = readValue(key, fallback, codec)
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
      writeValue(key, resolved, codec)
    },
    [key, fallback, codec],
  )

  const remove = useCallback(() => writeValue<T>(key, null, codec), [key, codec])

  return [value, setValue, remove] as const
}

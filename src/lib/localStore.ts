// LocalStorage 를 여러 컴포넌트가 함께 읽도록 키마다 값과 구독자를 둔다.
// 같은 원문(raw)이면 같은 객체를 돌려주어 useSyncExternalStore 가 다시 그리지 않게 한다.

export interface StorageCodec<T> {
  parse: (raw: string) => T
  serialize: (value: T) => string
}

export function jsonCodec<T>(validate: (value: unknown) => T): StorageCodec<T> {
  return {
    parse: (raw) => validate(JSON.parse(raw)),
    serialize: (value) => JSON.stringify(value),
  }
}

export const stringCodec: StorageCodec<string> = {
  parse: (raw) => raw,
  serialize: (value) => value,
}

interface Entry {
  raw: string | null
  value: unknown
}

const cache = new Map<string, Entry>()
const listeners = new Map<string, Set<() => void>>()

function getRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function readValue<T>(key: string, fallback: T, codec: StorageCodec<T>): T {
  const raw = getRaw(key)
  const hit = cache.get(key)
  if (hit && hit.raw === raw) return hit.value as T
  let value = fallback
  if (raw !== null) {
    try {
      value = codec.parse(raw)
    } catch {
      value = fallback
    }
  }
  cache.set(key, { raw, value })
  return value
}

function emit(key: string) {
  listeners.get(key)?.forEach((listener) => listener())
}

/** 값을 쓴다. 저장 공간이 모자라면 예외를 그대로 던진다 */
export function writeValue<T>(key: string, value: T | null, codec: StorageCodec<T>): void {
  if (value === null) {
    window.localStorage.removeItem(key)
    cache.delete(key)
  } else {
    const raw = codec.serialize(value)
    window.localStorage.setItem(key, raw)
    cache.set(key, { raw, value })
  }
  emit(key)
}

export function subscribe(key: string, listener: () => void): () => void {
  let set = listeners.get(key)
  if (!set) {
    set = new Set()
    listeners.set(key, set)
  }
  set.add(listener)
  return () => {
    set.delete(listener)
  }
}

// 다른 탭에서 바꾼 값도 화면에 반영한다
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.storageArea !== window.localStorage) return
    if (event.key === null) {
      for (const key of listeners.keys()) emit(key)
    } else {
      emit(event.key)
    }
  })
}

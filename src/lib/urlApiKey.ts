import { stringCodec, writeValue } from './localStore'
import { STORAGE_KEYS } from './storageKeys'

/**
 * 주소에 ?apiKey=xxx 가 있으면 LocalStorage 에 저장하고 주소에서 바로 지운다.
 * 저장했으면 true.
 */
export function consumeApiKeyFromUrl(): boolean {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('apiKey')) return false
  const key = (url.searchParams.get('apiKey') ?? '').trim()
  url.searchParams.delete('apiKey')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  if (!key) return false
  try {
    writeValue(STORAGE_KEYS.apiKey, key, stringCodec)
    return true
  } catch {
    return false
  }
}

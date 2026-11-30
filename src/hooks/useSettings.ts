import { stringCodec } from '../lib/localStore'
import { STORAGE_KEYS } from '../lib/storageKeys'
import { DEFAULT_GEMINI_MODEL } from '../services/gemini'
import { useLocalStorage } from './useLocalStorage'

/** LocalStorage `consumables_api_key`: 사용자가 넣은 Gemini API Key (문자열 그대로) */
export function useApiKey() {
  return useLocalStorage(STORAGE_KEYS.apiKey, '', stringCodec)
}

export function useGeminiModel() {
  return useLocalStorage(STORAGE_KEYS.model, DEFAULT_GEMINI_MODEL, stringCodec)
}

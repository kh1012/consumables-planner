import { useEffect, useRef, useState } from 'react'
import { normalizeApiKey } from '../lib/apiKey'
import { GeminiError, verifyApiKey } from '../services/gemini'
import { useApiKey, useGeminiModel } from './useSettings'

export type SaveResult = 'verified' | 'unverified'

/**
 * API Key 입력 칸의 상태와 저장. 저장 전에 Google 에 키를 한 번 확인하고,
 * 키가 틀렸을 때만 저장하지 않는다(네트워크 · 한도 오류는 저장하고 'unverified').
 */
export function useApiKeyEntry(onSaved?: (result: SaveResult) => void) {
  const [, setApiKey] = useApiKey()
  const [model] = useGeminiModel()
  const [draft, setDraftState] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => controllerRef.current?.abort(), [])

  const setDraft = (value: string) => {
    setDraftState(value)
    if (error) setError('')
  }

  const submit = async () => {
    const key = normalizeApiKey(draft)
    if (!key || checking) return
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setChecking(true)
    setError('')
    let result: SaveResult = 'verified'
    try {
      await verifyApiKey(key, model, controller.signal)
    } catch (caught) {
      if (controller.signal.aborted) return
      if (caught instanceof GeminiError && caught.kind === 'auth') {
        setChecking(false)
        setError('키가 올바르지 않아요. 복사한 키를 다시 확인해 주세요.')
        return
      }
      result = 'unverified'
    }
    if (controller.signal.aborted) return
    try {
      setApiKey(key)
    } catch {
      setChecking(false)
      setError('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.')
      return
    }
    setChecking(false)
    setDraftState('')
    onSaved?.(result)
  }

  return { draft, setDraft, checking, error, submit }
}

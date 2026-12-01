export const STORAGE_KEYS = {
  items: 'consumables_items',
  /** Gemini 앱용 프롬프트를 복사할 때의 소모품 순서(답의 번호를 id 로 바꿀 때 씀) */
  appPrompt: 'consumables_app_prompt',
} as const

/** 0.8.0 에서 없앤 API Key 방식이 남긴 값. 기기에 키를 남겨 두지 않게 시작할 때 지운다 */
const LEGACY_KEYS = ['consumables_api_key', 'consumables_gemini_model']

export function removeLegacyStorage(): void {
  try {
    for (const key of LEGACY_KEYS) localStorage.removeItem(key)
  } catch {
    // 저장소를 쓸 수 없으면 지울 것도 없다
  }
}

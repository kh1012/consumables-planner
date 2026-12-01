export const STORAGE_KEYS = {
  items: 'consumables_items',
  apiKey: 'consumables_api_key',
  model: 'consumables_gemini_model',
  /** Gemini 앱용 프롬프트를 복사할 때의 소모품 순서(답의 번호를 id 로 바꿀 때 씀) */
  appPrompt: 'consumables_app_prompt',
} as const

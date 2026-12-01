/** 붙여 넣은 글에서 공백, 줄바꿈을 빼고 키만 남긴다 */
export function normalizeApiKey(text: string): string {
  return text.replace(/\s+/g, '')
}

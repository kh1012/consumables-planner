/** Gemini 로 한 번에 보낼 수 있게 고르는 사진 수 */
export const MAX_IMAGES = 10

/** 긴 스크롤 캡처는 세로가 이보다 길면 줄인다 */
const MAX_HEIGHT = 7200

async function loadImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // HTMLImageElement 로 다시 시도
    }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  try {
    await img.decode()
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('이미지를 열 수 없어요. JPG 나 PNG 캡처로 다시 시도해 주세요.')
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
}

/** 클립보드에 넣을 PNG. PNG 는 그대로, 나머지는 가로 최대 1600 으로 줄여 PNG 로 바꾼다(Safari 클립보드는 PNG 만 확실히 받는다) */
export async function toPngBlob(file: File, maxWidth = 1600): Promise<Blob> {
  if (file.type === 'image/png') return file
  const image = await loadImage(file)
  try {
    const scale = Math.min(1, maxWidth / image.width, MAX_HEIGHT / image.height)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('사진을 바꾸지 못했어요')
    ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('사진을 바꾸지 못했어요')
    return blob
  } finally {
    image.close()
  }
}

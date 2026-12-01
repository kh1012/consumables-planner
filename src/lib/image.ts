import type { ImagePayload } from '../services/gemini'

const PASS_THROUGH_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
/**
 * 이보다 작은 JPEG, PNG, WebP 는 그대로 보낸다. 더 크면 JPEG 로 줄인다.
 * iPhone 캡처(PNG)는 1 ~ 3MB 라 그대로 보내면 올리는 데 오래 걸리고, JPEG 로 바꿔도 글자는 읽힌다.
 */
const MAX_BYTES_AS_IS = 1.2 * 1024 * 1024
/** 긴 스크롤 캡처도 글자를 읽을 수 있게 가로를 기준으로 줄인다 */
const MAX_WIDTH = 1440
const MAX_HEIGHT = 7200
/** 한 번에 올릴 수 있는 사진 수 */
export const MAX_IMAGES = 10
/** 여러 장을 한 요청에 담을 때 원본 크기 합의 상한(base64 로 늘어나도 Gemini 요청 상한 20MB 안에 들게) */
const TOTAL_BYTES_BUDGET = 12 * 1024 * 1024
/** 줄인 뒤에도 base64 길이 합이 이보다 크면 보내지 않는다 */
const MAX_TOTAL_BASE64 = 18 * 1024 * 1024

interface PrepareOptions {
  maxBytesAsIs?: number
  maxWidth?: number
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('파일을 읽지 못했어요'))
    reader.readAsDataURL(blob)
  })
}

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

/** Gemini 에 보낼 이미지: 작으면 그대로, 크면 JPEG 로 줄인다 */
export async function prepareImage(file: File, options: PrepareOptions = {}): Promise<ImagePayload> {
  const maxBytesAsIs = options.maxBytesAsIs ?? MAX_BYTES_AS_IS
  const maxWidth = options.maxWidth ?? MAX_WIDTH
  if (PASS_THROUGH_TYPES.has(file.type) && file.size <= maxBytesAsIs) {
    return { base64: await blobToBase64(file), mimeType: file.type }
  }
  const image = await loadImage(file)
  try {
    const scale = Math.min(1, maxWidth / image.width, MAX_HEIGHT / image.height)
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('이미지를 줄이지 못했어요')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image.source, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob) throw new Error('이미지를 줄이지 못했어요')
    return { base64: await blobToBase64(blob), mimeType: 'image/jpeg' }
  } finally {
    image.close()
  }
}

/** 한 장에 쓸 수 있는 원본 크기: 장 수가 늘면 나눠 쓴다 */
export function perImageBudget(count: number): number {
  return Math.min(MAX_BYTES_AS_IS, Math.floor(TOTAL_BYTES_BUDGET / Math.max(1, count)))
}

/**
 * 여러 장을 한 요청에 담을 수 있게 준비한다. 휴대폰 메모리를 아끼려고 한 장씩 차례로 줄인다.
 * 합이 너무 크면 Error 를 던진다.
 */
export async function prepareImages(files: File[]): Promise<ImagePayload[]> {
  const options: PrepareOptions = {
    maxBytesAsIs: perImageBudget(files.length),
    maxWidth: files.length > 3 ? 1280 : MAX_WIDTH,
  }
  const images: ImagePayload[] = []
  for (const file of files) images.push(await prepareImage(file, options))
  const total = images.reduce((sum, image) => sum + image.base64.length, 0)
  if (total > MAX_TOTAL_BASE64) throw new Error('사진이 너무 커요. 장 수를 줄여 다시 시도해 주세요.')
  return images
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

export function coupangSearchUrl(name: string): string {
  return `https://www.coupang.com/np/search?q=${encodeURIComponent(name.trim())}`
}

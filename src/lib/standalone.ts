/** 홈 화면에 추가한 앱(standalone)으로 열렸는지 */
export function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || (window.matchMedia?.('(display-mode: standalone)').matches ?? false)
}

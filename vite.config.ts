/// <reference types="vitest/config" />
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 배포 때는 BASE_PATH=/<저장소 이름>/ 로 빌드한다(.github/workflows/deploy.yml)
const base = process.env.BASE_PATH ?? '/'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/** 설정 화면에 버전과 함께 보여 줄 빌드 표시: 커밋 앞 7자리, git 이 없으면 dev */
function buildCommit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(buildCommit()),
    __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      // 아이콘 · 파비콘 · iOS 스플래시는 pwa-assets.config.ts 로 빌드 때 만든다
      pwaAssets: {
        config: true,
        overrideManifestIcons: true,
        injectThemeColor: false,
      },
      manifest: {
        id: base,
        name: '소모품 플래너',
        short_name: '소모품',
        description: '소모품 교체 주기와 여분 재고를 관리하는 앱',
        lang: 'ko',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        theme_color: '#f2f2f7',
        background_color: '#f2f2f7',
        categories: ['lifestyle', 'productivity', 'utilities'],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        // manifest.webmanifest 는 플러그인이 따로 넣는다(겹치면 workbox 가 precache 를 만들지 못한다)
        // 스플래시 그림은 홈 화면에 추가할 때 iOS 가 한 번 받으므로 미리 캐시하지 않는다
        globIgnores: ['**/apple-splash-*'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})

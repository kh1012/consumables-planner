# 소모품 플래너

칫솔모, 정수기 필터처럼 주기적으로 바꾸는 소모품의 교체일과 여분 재고를 관리하는 개인용 PWA.
서버 없이 모든 자료를 브라우저 LocalStorage 에 저장하고, iPhone 홈 화면에 추가해 앱처럼 쓴다.

## 기능

- **홈**: 다음 교체일(`lastReplacedAt + cycleDays`)이 가까운 순으로 정렬, D-Day 배지와 진행 막대 색
  - 여유(7일 초과) 초록, 임박(D-7 ~ D-1) 주황, 초과(D-Day 와 D+) 빨강
  - 교체 버튼: 확인 뒤 마지막 교체일을 오늘로, 이전 날짜는 `history` 에, 여분이 있으면 1 차감. 알림에서 되돌리기
  - 카드를 누르면 고치기(이름, 카테고리, 주기, 마지막 교체일, 여분, 교체 기록, 삭제)
- **구매 필요**: 여분 0 이고 교체일이 14일 안이거나 지난 품목. 쿠팡 검색 버튼(`https://www.coupang.com/np/search?q=...`)
- **주문내역 입고**: 쇼핑몰 주문 내역 캡처를 올리면 Gemini(`gemini-2.5-flash`)가 등록된 소모품과 맞는 상품, 묶음 수 × 주문 수량을 JSON 으로 돌려준다. 확인 창에서 품목 · 수량을 고친 뒤 **재고 반영**
- **설정**: Gemini API Key 저장 · 삭제(BYOK), 모델 이름, JSON 백업 내보내기 · 불러오기, 모두 지우기
  - `?apiKey=xxx` 로 열면 키를 저장하고 `history.replaceState` 로 주소에서 바로 지운다

## 기술

- React 19, Vite 8, TypeScript, Tailwind CSS 4, lucide-react
- `vite-plugin-pwa` (generateSW, 오프라인 precache, 새 버전 알림)
- `@vite-pwa/assets-generator` 로 빌드 때 아이콘 · 파비콘 · iOS 스플래시(라이트 · 다크) 생성(`pwa-assets.config.ts`, 원본 `public/logo.svg`)
- Gemini API 는 SDK 없이 `fetch` 로 직접 호출(`responseSchema` 로 JSON 배열 고정)

## 실행

```bash
npm install
npm run dev        # 개발 서버
npm test           # 단위 시험(vitest)
npm run lint       # oxlint
npm run build      # 타입 검사 + 빌드 → dist/
npm run preview    # 빌드 결과 보기
```

휴대폰에서 같은 와이파이로 보려면 `npm run dev -- --host` 로 띄운 뒤 표시된 주소로 연다(서비스 워커는 HTTPS 또는 localhost 에서만 동작).

## 배포

```bash
npm run deploy     # 시험 → BASE_PATH=/<저장소 이름>/ 로 빌드 → dist 를 gh-pages 브랜치에 올림
```

- GitHub Pages 원본은 `gh-pages` 브랜치 루트
- GitHub Free 에서는 private 저장소에 Pages 를 켤 수 없다. 저장소를 공개로 바꾸거나 Pro 요금제가 필요하다(코드에는 비밀 값이 없고, 자료는 각 기기 LocalStorage 에만 있다)
- push 할 때마다 자동 배포하려면 `docs/github-pages-workflow.yml` 을 `.github/workflows/deploy.yml` 로 옮기고 Pages 원본을 GitHub Actions 로 바꾼다. 이 파일을 push 하려면 gh 토큰에 `workflow` 권한이 필요하다(`gh auth refresh -h github.com -s workflow`)

## 자료 형식

LocalStorage `consumables_items`:

```ts
interface ConsumableItem {
  id: string             // UUID
  name: string
  category: string       // 욕실, 주방, 생활, 기타
  cycleDays: number
  lastReplacedAt: string // YYYY-MM-DD
  spareCount: number
  history: string[]      // 지난 교체일, 오래된 순
}
```

- `consumables_api_key`: Gemini API Key 문자열
- `consumables_gemini_model`: 모델 이름(없으면 `gemini-2.5-flash`)
- 백업 파일: `{ app: "consumables-planner", version: 1, exportedAt, items }`. API Key 는 넣지 않는다

## 알아 둘 것

- iOS 홈 화면 앱은 Safari 와 저장 공간이 따로다. Safari 에서 넣은 키 · 자료는 홈 화면 앱에 보이지 않으니, 앱으로 연 뒤 설정에서 키를 붙여 넣거나 백업 파일로 옮긴다
- `?apiKey=` 방식은 키가 브라우저 방문 기록과 호스팅 서버 접속 기록에 남을 수 있다. 개인 기기에서만 쓰고, 가능하면 설정 화면에 붙여 넣는다
- 키는 브라우저에서 Google 로 바로 보내진다. Google AI Studio 에서 키 사용 범위를 Generative Language API 로 제한해 두면 안전하다
- `gemini-2.5-flash` 가 종료되면 설정의 모델 칸에 새 모델 이름을 넣는다

## 폴더

```
src/
  types.ts                  자료 형식
  lib/                      날짜 · 일정 계산 · 품목 규칙 · LocalStorage store · 백업 · 이미지 줄이기
  hooks/                    useLocalStorage · useConsumables · useSettings · useToday
  services/gemini.ts        Gemini 호출 · 프롬프트 · 응답 검사
  components/               시트 · 확인 창 · 알림 · 카드 · 입력 시트 · 주문내역 입고 시트 · 탭 바
  views/                    홈 · 구매 필요 · 설정
```

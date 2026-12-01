# 소모품 플래너

칫솔모, 정수기 필터, 면도날처럼 몇 주나 몇 달에 한 번 바꾸는 물건을 관리하는 웹앱이다. 언제 바꿨는지, 다음엔 언제 바꿔야 하는지, 여분이 몇 개 남았는지를 한 화면에서 본다.

서버는 없다. 자료는 모두 브라우저 LocalStorage 에 저장되고, 아이폰 홈 화면에 추가하면 앱처럼 열린다.

바로 써 보기: https://kh1012.github.io/consumables-planner/

## 할 수 있는 것

홈에는 등록한 소모품이 다음 교체일이 가까운 순서로 나온다. 교체일까지 7일 넘게 남았으면 초록, 일주일 안이면 주황, 당일이거나 지났으면 빨강으로 표시된다. 카드의 교체 버튼을 누르면 마지막 교체일이 오늘로 바뀌고 여분이 있으면 하나 줄어든다. 이전 교체일은 기록으로 남는다. 잘못 눌렀으면 알림에서 되돌리면 된다.

구매 필요 탭에는 여분이 다 떨어졌는데 교체일이 2주 안으로 다가왔거나 이미 지난 품목만 모인다. 품목 옆 버튼을 누르면 쿠팡 검색 결과가 열린다.

주문내역 입고는 쇼핑몰 주문내역 캡처로 여분 재고를 채우는 기능이다. 캡처를 올리면 Gemini 가 등록해 둔 소모품과 맞는 상품을 찾아 수량을 계산해 준다. 6개입을 2개 샀으면 12개로 센다. 결과를 보고 품목이나 수량을 고친 다음 반영하면 된다.

사진은 한 번에 10장까지 고를 수 있다. 여러 장은 한 요청에 묶어 보내고, 화면을 내리며 찍어서 같은 주문 줄이 두 장에 겹쳐 나오면 한 번만 세도록 Gemini 에 일러 둔다. 주문일이나 주문번호가 다르면 다른 주문으로 보고 더한다. 1.2MB 넘는 캡처는 JPEG 로 줄여 올리고, 장 수가 많으면 더 줄여서 요청 크기 상한(20MB) 안에 맞춘다. 캡처에서 상품과 수량을 옮겨 적는 일이라 모델의 추론 양은 낮게(`thinkingLevel: low`) 둔다. 추론을 길게 하면 답이 수십 초 늦어진다.

API Key 가 없거나 더 빨리 끝내고 싶으면 Gemini 앱을 써도 된다. 웹앱이 Gemini 앱에 보내기를 대신 누르거나 답을 받아 올 수는 없어서, 그 두 번만 사람이 누르게 했다.

1. 입고 방법에서 "Gemini 앱으로 읽기"를 고르고 주문내역 사진을 고른다
2. "사진과 프롬프트 복사하고 Gemini 열기"를 누르면 고른 사진(PNG)과 프롬프트를 클립보드에 함께 넣고 Gemini 를 연다. Gemini 입력 칸을 길게 눌러 붙여 넣는다. Gemini 가 사진 여러 장과 글을 한 번에 받는지는 기기에서 확인해야 해서, 안 되면 "공유 창으로 보내기"나 "프롬프트만 복사하고 Gemini 열기"를 쓴다. 공유 창에는 사진만 담는다. 글을 함께 담으면 사진만 받는 공유 확장이 목록에서 빠질 수 있어서다
3. Gemini 에서 보내기를 누르고, 답에 나온 코드 블록의 복사 단추를 누른 뒤 돌아온다
4. "결과 붙여넣고 더하기"를 누르면 확인 창 없이 바로 재고에 더한다. 잘못 읽었으면 알림의 되돌리기를 누른다. 목록과 맞추지 못한 상품이 있으면 그때만 확인 창을 띄워 더할 소모품을 고르게 한다

답은 JSON 객체 하나로 받는다. 읽은 사진 수(`photos`), 목록과 맞춘 상품(`found`), 맞추지 못한 상품(`others`)이 들어간다. 사진 수가 0 이면 Gemini 입력 칸에 사진이 붙지 않은 것이라 그렇게 알려 준다. 맞춘 상품은 목록 번호와 이름으로 받는다. 이름이 그대로 맞으면 이름으로, 아니면 보낸 때의 번호 순서로 소모품을 찾는다. Gemini 를 쓰는 사이 iOS 가 이 앱을 닫아도, 보낸 지 30분 안이면 다시 열 때 결과 붙여넣기 창부터 뜬다. 보낸 때의 순서와 이 상태는 LocalStorage(`consumables_app_prompt`)에 남는다.

설정에서는 API Key 와 모델 이름을 바꾸고, 자료를 JSON 파일로 백업하거나 불러온다.

## Gemini API Key

주문내역 입고를 쓰려면 본인 Gemini API Key 가 있어야 한다. [Google AI Studio](https://aistudio.google.com/apikey) 에서 무료로 만들 수 있다.

키는 앱 화면에서 넣는다. 키 없이 주문내역 입고를 누르면 키 입력 창이 뜨고, 설정 화면에서도 넣거나 바꿀 수 있다. 저장할 때 그 키로 모델 정보를 한 번 읽어 보고, 틀린 키면 저장하지 않는다. 이 확인에는 토큰이 들지 않는다. 분석하다가 키 오류가 나면 그 자리에서 새 키를 넣고 같은 캡처로 다시 분석할 수 있다.

키는 이 기기의 LocalStorage 에만 저장되고, 분석할 때 브라우저에서 Google 로 바로 간다. 중간에 거치는 서버는 없다. 그래도 AI Studio 에서 키 사용 범위를 Generative Language API 로 묶어 두는 편이 안전하다.

모델은 기본으로 `gemini-flash-latest` 를 쓴다. Google 이 늘 최신 Flash 모델로 연결해 주는 이름이다. 처음에는 `gemini-2.5-flash` 로 고정했는데, 새로 만든 키에서는 모델 목록에는 나오면서도 분석 요청은 404 로 막혔다. 고정 이름은 이렇게 갑자기 막힐 수 있어서 바꿨다. 분석하다 모델 오류가 나면 Google 이 보낸 오류 글을 그대로 보여 주고, Google 이 다른 모델을 알려 주면 그 모델로 바로 다시 분석할 수 있다. 원하는 모델이 있으면 설정에서 이름을 넣으면 된다.

Google 쪽 사용량이 몰리면 "This model is currently experiencing high demand" 같은 503 오류가 온다. 이때는 2초, 5초를 기다렸다가 같은 모델로 두 번 더 보내 본다. 그래도 안 되거나 모델이 막혔거나 한도를 넘으면 `gemini-3.5-flash`, `gemini-flash-lite-latest` 순서로 넘어간다. 다른 모델이 답했으면 결과 화면에 어떤 모델로 읽었는지 적어 준다.

주소 뒤에 `?apiKey=...` 를 붙여 열어도 키가 저장되고 주소에서는 바로 지워진다. 다만 이렇게 하면 키가 방문 기록이나 서버 접속 기록에 남을 수 있어서 권하지 않는다.

## 아이폰에서 쓰기

1. Safari 로 위 주소를 연다
2. 아래쪽 공유 버튼을 누르고 홈 화면에 추가를 고른다
3. 홈 화면에 생긴 아이콘으로 연다

홈 화면 앱은 Safari 와 저장 공간을 따로 쓴다. Safari 에서 넣은 키나 자료는 홈 화면 앱에서 보이지 않으니, 앱으로 연 다음 키를 다시 넣거나 백업 파일로 옮겨야 한다.

한 번 열고 나면 인터넷이 없어도 열린다. 새 버전이 올라오면 화면 아래에 업데이트 알림이 뜬다.

## 개발

React 19, Vite 8, TypeScript, Tailwind CSS 4, lucide-react 를 쓴다. PWA 설정은 vite-plugin-pwa 로 하고, 아이콘과 iOS 스플래시 이미지는 빌드할 때 `public/logo.svg` 에서 `@vite-pwa/assets-generator` 로 만든다(`pwa-assets.config.ts`). Gemini 는 SDK 없이 `fetch` 로 부르고 `responseSchema` 로 응답을 JSON 배열로 고정한다.

```bash
npm install
npm run dev        # 개발 서버
npm test           # vitest
npm run lint       # oxlint
npm run build      # 타입 검사 후 dist/ 로 빌드
npm run preview    # 빌드 결과 띄우기
```

휴대폰으로 개발 서버를 보려면 `npm run dev -- --host` 로 띄우고 같은 와이파이에서 표시된 주소로 들어간다. 서비스 워커는 HTTPS 나 localhost 에서만 돌아서, 오프라인 동작은 배포한 주소에서 확인해야 한다.

### 배포

```bash
npm run deploy
```

시험을 돌리고 `BASE_PATH=/consumables-planner/` 로 빌드한 다음 `dist` 를 `gh-pages` 브랜치에 올린다. GitHub Pages 가 이 브랜치 루트를 내보낸다.

커밋하지 않은 변경이 있으면 배포하지 않는다. 설정 화면 맨 아래에 버전과 함께 커밋 앞 7자리와 빌드 시각이 나오는데, 이 값이 실제로 올라간 코드와 어긋나지 않게 하려는 것이다. 기능을 내보낼 때는 `npm version <새 버전> --no-git-tag-version` 으로 `package.json` 버전도 올린다.

push 할 때마다 자동으로 배포하고 싶으면 `docs/github-pages-workflow.yml` 을 `.github/workflows/deploy.yml` 로 옮기고 Pages 원본을 GitHub Actions 로 바꾸면 된다. 이 파일을 push 하려면 gh 토큰에 `workflow` 권한이 있어야 한다(`gh auth refresh -h github.com -s workflow`).

## 바뀐 것

- 0.7.1 Gemini 답에 읽은 사진 수와 목록과 맞추지 못한 상품도 받음, 사진이 안 붙었으면 그렇다고 알려 주고, 못 맞춘 상품은 더할 소모품을 직접 고름
- 0.7.0 사진과 프롬프트를 클립보드에 함께 넣고 Gemini 를 여는 단추(Gemini 입력 칸에 한 번 붙여 넣기), 공유 창은 보조 링크로
- 0.6.1 공유에 사진만 담음(글을 함께 담으면 공유 창에 Gemini 가 뜨지 않아서), 공유 창에 없을 때 Gemini 를 바로 여는 링크
- 0.6.0 Gemini 앱 방법을 줄임: 앱에서 사진을 골라 공유 창으로 프롬프트와 함께 보내고, 돌아와 한 번 누르면 확인 없이 바로 더함(되돌리기 있음), iOS 가 앱을 닫아도 다시 열면 결과 붙여넣기 창부터
- 0.5.0 Gemini 앱에서 읽고 결과를 붙여 넣는 입고 방법 추가, 입고를 누르면 방법을 고르는 창
- 0.4.2 설정을 열면 바로 새 버전을 확인하고, 있으면 버전 옆에 "업데이트 있음" 단추를 보여 줌
- 0.4.1 분석을 빠르게: 모델이 답하기 전 추론 양을 낮춤(`thinkingLevel: low`), 1.2MB 넘는 캡처는 JPEG 로 줄여 올림, 읽는 중 화면에 지난 초 표시
- 0.4.0 주문내역 사진 여러 장(최대 10장)을 한 번에 입고, 모델이 붐비면 다시 보내고 다른 모델로 넘어감, 설정에 커밋과 빌드 시각 표시
- 0.3.0 기본 모델을 `gemini-flash-latest` 로 바꿈, 모델 오류 때 Google 오류 글과 다른 모델로 다시 분석
- 0.2.0 API Key 를 앱 화면에서 넣고 저장 전에 확인, 키 오류면 그 자리에서 다시 넣기
- 0.1.0 첫 버전

## 자료 형식

LocalStorage `consumables_items` 에 아래 형식의 배열이 들어간다.

```ts
interface ConsumableItem {
  id: string             // UUID
  name: string
  category: string       // 욕실, 주방, 생활, 기타
  cycleDays: number      // 교체 주기(일)
  lastReplacedAt: string // YYYY-MM-DD
  spareCount: number     // 여분 개수
  history: string[]      // 지난 교체일, 오래된 것부터
}
```

다른 키도 두 개 쓴다.

- `consumables_api_key` 에는 Gemini API Key 가 들어간다
- `consumables_gemini_model` 에는 모델 이름이 들어간다. 비어 있으면 `gemini-flash-latest` 를 쓴다
- `consumables_app_prompt` 에는 Gemini 앱용 프롬프트를 복사한 때의 소모품 id 순서가 들어간다

백업 파일은 `{ app: "consumables-planner", version: 1, exportedAt, items }` 형식이다. API Key 는 백업에 넣지 않는다.

## 폴더

```
src/
  types.ts           자료 형식
  lib/               날짜 계산, 교체 일정, 품목 규칙, LocalStorage, 백업, 이미지 줄이기
  hooks/             useLocalStorage, useConsumables, useSettings, useApiKeyEntry, useToday
  services/gemini.ts Gemini 호출, 프롬프트, 응답 검사, 키 확인
  components/        시트, 확인 창, 알림, 카드, 입력 시트, API Key 시트, 주문내역 입고 시트, 탭 바
  views/             홈, 구매 필요, 설정
```

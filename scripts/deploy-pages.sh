#!/usr/bin/env bash
# dist 를 gh-pages 브랜치에 올려 GitHub Pages 로 배포한다.
# 사용: npm run deploy
set -euo pipefail
cd "$(dirname "$0")/.."

REMOTE_URL=$(git remote get-url origin)
REPO_NAME=$(basename -s .git "$REMOTE_URL")
COMMIT=$(git rev-parse --short HEAD)

# 설정 화면의 빌드 표시(커밋)가 실제 코드와 맞게, 커밋하지 않은 변경이 있으면 배포하지 않는다
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "커밋하지 않은 변경이 있어 배포하지 않았어요. 커밋한 뒤 다시 실행해 주세요." >&2
  exit 1
fi

npm test
BASE_PATH="/${REPO_NAME}/" npm run build
cp dist/index.html dist/404.html
touch dist/.nojekyll

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
cp -R dist/. "$TMP"/
git -C "$TMP" init -q -b gh-pages
git -C "$TMP" add -A
git -C "$TMP" -c user.name="$(git config user.name)" -c user.email="$(git config user.email)" commit -q -m "deploy ${COMMIT}"
git -C "$TMP" push -q --force "$REMOTE_URL" gh-pages
echo "배포함: ${COMMIT} → gh-pages"

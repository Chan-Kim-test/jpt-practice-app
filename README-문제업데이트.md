# 문제 업데이트 방법

앱(`index.html`)은 내장 500문항만으로 완전히 동작합니다. 새 문제를 넣고 싶을 때만 아래를 쓰세요.

## 가장 쉬운 방법 — 같은 폴더의 questions.json 교체

1. `questions.json`의 `questions` 배열에 새 문항을 추가합니다 (형식은 파일 안 `_example` 참고).
2. `version` 숫자를 올립니다 (예: 1 → 2).
3. 앱 폴더에 `index.html`, `audio/`, `questions.json`을 함께 두고 엽니다.
4. 앱 아래쪽 **🔄 문제 업데이트 확인**을 누르면 받아서 캐시하고, 새로고침하면 적용됩니다.
   자동 확인은 24시간에 한 번 일어납니다.

## 원격으로 주기적 업데이트 — URL만 바꾸기

1. `questions.json`을 https로 접근 가능한 곳에 올립니다.
   (예: GitHub Pages, GitHub raw 주소. 브라우저가 읽을 수 있게 CORS 허용이 필요합니다.
   Google Drive 공유 링크는 직접 JSON을 주지 않아 보통 동작하지 않습니다.)
2. `index.html`에서 `DATA_UPDATE.url` 값을 그 주소로 바꿉니다.
   ```js
   const DATA_UPDATE = { url: "https://…/questions.json", checkHours: 24, builtinVersion: 1 };
   ```
3. 이후에는 그 JSON 파일만 교체하고 `version`을 올리면, 폰에서 앱을 열 때
   하루 한 번 자동으로 확인해 새 데이터를 받아 둡니다. 오프라인이면 캐시/내장 문제로 풉니다.

## 문항 형식

- 필수: `id`(영문·숫자·`-`·`_`), `part`(P1~P8 또는 D), `lvl`(n4/n3/n2),
  `choices`(3~4개), `a`(정답 인덱스, 0부터)
- 문제 본문 중 하나: `stem`(독해 문장), `passage`(지문), `listen`(청해 대본), `artSvg`(P1 그림 SVG)
- 해설: `inst`(지시문), `point`(핵심 포인트), `note`(요점 노트 제목), `full`(완성 문장), `ko`(한국어 해석), `tag`
- 청해 새 문항은 `listen: { "lines": [{"sp":"A","jp":"…","ko":"…"}], "q": "質問…" }` 와
  음성 주소 `audioUrl`(https 또는 상대 경로)을 함께 넣으세요.
- Part 1·2 보기 한국어 뜻은 최상위 `cho_ko`에 `{ "보기 문장": "한국어 뜻" }` 형태로 넣습니다.
- 보기 순서는 적은 그대로 나옵니다. 정답 위치(①~④)를 골고루 섞어 적으세요.
- 같은 `id`로 넣으면 기존 문항이 교체됩니다 (정답·해설 수정용). 새 `id`는 뒤에 추가됩니다.
- 풀이 기록은 `id` 기준이라 업데이트해도 유지됩니다. 형식이 틀린 문항은 건너뜁니다.

# 문제 업데이트 방법 (자동 + 수동 OTA)

앱(`index.html`)은 내장 **500문항 + 청해 오디오 + 일러스트 35장**만으로 오프라인에서 완전히 동작합니다.
여기에 더해 매주 자동으로 새 문제를 받거나, 직접 새 문제를 추가할 수 있습니다.

---

## 1. 매주 월요일 자동 업데이트 (청해 Part 1~4 MP3 + 독해 Part 5~8)

1. GitHub 저장소 **Settings → Secrets and variables → Actions**에 `GEMINI_API_KEY` 시크릿을 등록합니다.
2. `.github/workflows/weekly-content-update.yml`이 매주 월요일 오전 9시(KST, `0 0 * * 1` UTC)에 자동 실행됩니다. (Actions 탭에서 **Run workflow**로 수동 실행도 가능)
3. 워크플로가 `scripts/weekly-content-updater.mjs`와 `scripts/generate-ota-audio.py`를 실행해:
   - **청해 Part 1~4** 각 1문항 + 일본어 원어민 TTS MP3(`audio/ota-YYYYMMDD-p1~p4.mp3`)
   - **독해 Part 5~8** 각 1문항
   총 **8문항**을 생성해 `questions.json`의 `version`을 올려 `main` 브랜치에 자동 반영합니다.
4. 앱은 원격 URL(`https://raw.githubusercontent.com/Chan-Kim-test/jpt-practice-app/main/questions.json`)을 24시간마다 자동 확인하며, 화면 아래 **🔄 문제 업데이트 확인** 버튼을 누르면 새로고침 없이 즉시 반영됩니다.

---

## 2. 수동으로 문제 추가·수정하기 (`questions.json`)

1. `questions.json`의 `questions` 배열에 새 문항을 추가합니다 (형식은 파일 안 `_example` 참고).
2. `version` 정수 숫자를 1 올립니다 (예: `1 → 2`).
3. `main` 브랜치에 푸시하거나 로컬 서버에서 **🔄 문제 업데이트 확인**을 누르면 즉시 캐시·적용됩니다.

---

## 3. 문항 형식

- 필수: `id`(영문·숫자·`-`·`_`), `part`(`P1`~`P8` 또는 `D`), `lvl`(`n4`/`n3`/`n2`), `choices`(3~4개), `a`(정답 인덱스, 0부터)
- 문제 본문 중 하나: `stem`(독해 문장), `passage`(지문), `listen`(청해 대본), `art`(내장 그림 키) 또는 `artSvg`
- 해설: `inst`(지시문), `point`(핵심 포인트), `note`(요점 노트 제목), `full`(완성 문장), `ko`(한국어 해석), `tag`
- 청해 새 문항은 `listen: { "lines": [{"sp":"A"|"B"|"N","jp":"…","ko":"…"}], "q": "質問…" }` 와 `audioUrl`(https 또는 `./audio/...`)을 함께 넣으세요.
- Part 1·2 보기 한국어 뜻은 최상위 `cho_ko`에 `{ "보기 문장": "한국어 뜻" }` 형태로 넣습니다.
- 보기 순서는 적은 그대로 나옵니다. 정답 위치(①~④)를 골고루 섞어 적으세요.
- 같은 `id`로 넣으면 기존 문항이 교체되고, 새 `id`는 뒤에 추가됩니다. 풀이 기록(`jpt_status_*` 등)은 `id` 기준이라 업데이트해도 유지됩니다.

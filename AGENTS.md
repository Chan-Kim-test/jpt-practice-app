# JPT 실전 학습장 — 프로젝트 인수인계 & 운영 가이드 (`AGENTS.md`)

이 문서는 `Chan-Kim-test/jpt-practice-app` 프로젝트에서 계속 작업할 AI 에이전트와 개발자를 위한 **학습자 프로필**, **앱 아키텍처**, **콘텐츠·배포·운영 규칙**을 정리합니다.

---

## 1. 학습자 프로필 & JPT 목표

- **학습자**: 찬님
- **목표 로드맵**: **N4 기초 완주 → 1차 목표 620점(회사 인증 3급) → 700점대(N3 핵심) → 최종 목표 860점(1급)**
- **시험 일정**:
  - **12/20(일)**: JPT 응시 (앱 내 D-Day 설정으로 관리)
- **핵심 학습 전략**:
  - 500문항 내장 문제(청해 P1~4 180문항 + 독해 P5~8 314문항 + 일상·J-POP 6문항)를 N4 → N3 → N2~N1 순으로 `외웠어요(mastered)` 전환
  - 오답 시 **5대 오답 원인**(`단어·어휘`, `문법·조사`, `조건·의도 놓침`, `소리 구분`, `실수·시간 부족`)을 태깅하고, **2단계 간격 복습 큐(`24시간 → 7일 최종 확인`)**에서 재출제해 장기 기억화
  - **풀 실전 모의고사(200문항 · 100분 · 5회)** 및 **미니 모의고사(32문항 · 20분 · 10회 + 랜덤)**로 파트별 시간 안배 및 점수 추이 점검

---

## 2. 앱 아키텍처 & 배포 환경 요약

- **GitHub 저장소**: `https://github.com/Chan-Kim-test/jpt-practice-app`
- **Chrome PWA (GitHub Pages)**: `https://chan-kim-test.github.io/jpt-practice-app/` (`main` 브랜치 루트 `/` 직접 서빙)
  - 루트에 `index.html`, `questions.json`, `audio/`, `images/`, `manifest.webmanifest`, `sw.js`, `icons/`가 위치해야 GitHub Pages가 즉시 반영됩니다.
  - `sw.js`는 `<audio>` 탐색(HTTP `Range` 요청)을 가로채지 않도록 반드시 `if (request.headers.has('range')) return;` 규칙을 유지합니다.
  - PWA 저장 안정화: `navigator.storage.persist()` 영구 저장소 요청, `localStorage` + IndexedDB(`jpt_practice_vault`) 이중 저장 및 자동 복구(`hydrateFromIdbVault`), 백그라운드 이탈 시 `keepalive` 즉시 Gist 동기화(`flushOnBackground`), `storage` 이벤트 다중 탭 실시간 동기화를 유지합니다.
- **Android APK Releases**: `https://github.com/Chan-Kim-test/jpt-practice-app/releases/latest`
  - Capacitor ID: `com.jptcoach.app` (`capacitor.config.json`, `webDir: "dist"`).
  - `scripts/build-web.mjs`가 루트 웹 자산을 `dist/`로 복사하고, `npx cap sync android`가 이를 Android 패키지로 묶습니다.
  - `.github/workflows/release-android-apk.yml`이 `v*` 태그 푸시 시 GitHub Repository Secrets(`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`)의 고정 서명 키와 `ANDROID_CERT_SHA256` 검증을 사용해 Signed Release APK를 빌드하고 `jpt-practice-app-v*.apk` 이름으로 Release를 생성·업로드합니다. `v1.0.5` 이상부터는 동일 서명 키로 덮어쓰기 업데이트되어 `localStorage` 학습 기록과 `jpt_github_token`이 유지됩니다.
- **원격 OTA 콘텐츠 피드 URL**:
  `https://raw.githubusercontent.com/Chan-Kim-test/jpt-practice-app/main/questions.json`
- **주간 문제 업데이트 (뮤즈 전담)**:
  - 매주 월요일 신규·보강 문제 업데이트는 **뮤즈(Muse)를 통해서만** `main` 브랜치의 `questions.json`(및 필요 시 `audio/`)에 직접 반영합니다.
  - 충돌을 방지하기 위해 GitHub Actions 기반 주간 자동 생성 크론 워크플로는 사용하지 않으며, 앱의 `DATA_UPDATE.url` 원격 OTA 페치만 유지합니다.

---

## 3. 앱 운영 및 배포 규칙

### A. 내장 데이터 및 저장소 호환성 (절대 보존)
- `index.html`의 내장 문제 배열(`P1`~`P8`, `DL`, `NZ*`, `ART*`, `arrange()`, `balance3()`, `balance4()`, `AUDIO_PACK`)의 `id` 및 보기 순서 로직은 기존 MP3/SVG 및 `jpt_*` `localStorage` 키와 1:1 매칭되어 있으므로 임의로 변경하지 않습니다.
- 기존 `jpt_status_*`, `jpt_cause_*`, `jpt_review_*`, `jpt_exam_*`, `jpt_full_*`, `jpt_answered`, `jpt_correct`, `jpt_streak` 키 이름을 유지합니다.

### B. OTA 문제·오디오만 추가/수정할 때
- `questions.json`의 `version`(정수)과 `updatedAt`, `changelog`를 함께 올리고 **`main` 브랜치에 푸시**합니다.
- 청해 OTA 문항의 `audioUrl`은 Android APK에서도 스트리밍되도록 `https://raw.githubusercontent.com/Chan-Kim-test/jpt-practice-app/main/audio/...` HTTPS 절대 경로를 사용합니다.
- 실전형 전면 개편(Part 4·8 3~4문항 연계 세트 `groupId`/`groupTitle`/`groupOrder`/`groupTotal`, Part 6 문맥·어휘 오문정정 강화, Part 2 3지선다) 기준은 `docs/실전개편-지침서.md`를 따릅니다. (앱 `v1.0.11`부터 `groupId` 묶음 세트 UI 지원)

### C. UI 또는 앱 기능을 수정할 때
1. **스타일 유지**: `index.html`의 Vanilla CSS 변수(`--bg`, `--paper`, `--paper2`, `--ink`, `--shu`, `--ai`, `--matcha`, `--gold`) 및 다크 모드·`env(safe-area-inset-*)` 체계를 유지합니다.
2. **PWA 캐시 갱신**: `sw.js`의 `CACHE_NAME` 버전을 올려 기존 사용자의 서비스 워커 캐시가 갱신되도록 합니다. (단, Capacitor 네이티브 앱 내부에서는 `sw.js`를 등록하지 않습니다.)
3. **품질 검증**: `npm run verify` 및 `npm run build`를 반드시 통과시킵니다.
4. **Android APK 릴리즈 갱신 시**:
   - `package.json`의 `version`과 `android/app/build.gradle`의 `versionCode`/`versionName`을 올립니다.
   - `npx cap sync android`로 웹 자산을 동기화하고, 로컬 Gradle 검증 시 `./gradlew -I init.mirror.gradle assembleDebug --no-daemon`(서명 환경변수 지정 시 `assembleRelease`)을 사용합니다.
   - `v*` 태그(예: `v1.0.5`)를 푸시해 `.github/workflows/release-android-apk.yml`이 고정 서명 키로 Signed Release APK 릴리즈를 생성하도록 합니다.

### D. 보안 및 Git 제외 규칙
- GitHub PAT(`jpt_github_token`), Android 서명 키스토어(`*.keystore`, `*.jks`, `*.p12`), 키스토어 비밀번호, 각종 API 키, 기타 시크릿·개인 토큰 등 민감 정보는 **절대 코드, 커밋, `questions.json`, JSON 백업 파일(`BACKUP_SKIP` 제외 목록)에 포함하지 않습니다.** (릴리스 서명 키는 GitHub Actions Secrets에만 보관합니다.)
- `node_modules/`, `dist/`, `*.apk`, `*.keystore`, `*.jks`, `*.p12`, `android/local.properties`, `android/app/build/`, `android/app/src/main/assets/public/`는 `.gitignore`를 통해 커밋에서 항상 제외합니다.

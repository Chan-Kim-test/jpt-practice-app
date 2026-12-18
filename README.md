# JPT 실전 학습장 (Android APK + Chrome PWA)

찬님의 JPT(일본어능력시험) 실전 대비를 위해 **N4 기초 → 620점(회사 인증 3급) → 860점(1급)** 로드맵으로 설계된 **Android APK + 설치형 오프라인 PWA** 학습 앱입니다.

## 핵심 기능
1. **내장 500문항 + 청해 오디오 + 일러스트 오프라인 지원**:
   - 청해 Part 1~4 (`180문항`, `audio/*.mp3` 및 팩 오디오) + 독해 Part 5~8 (`314문항`) + 일상·J-POP (`6문항`)
   - Part 1 사진묘사 일러스트 `35장` (`images/*.svg`), 후리가나 ON/OFF 저장, 배속(`1.0x`/`0.8x`) 저장
2. **시험일(D-Day) & 오늘의 학습 루틴**:
   - JPT 시험 날짜 D-Day 카운트다운(공식 JPT 시험·접수 일정 바로 가기 포함) 및 매일 4단계 학습 루틴 체크리스트·오늘 풀이 문항 수 기록
3. **2단계 간격 복습 큐(24시간 → 7일 최종 확인) & 5대 오답 원인 분석**:
   - 오답 또는 `🤔 헷갈렸어요 (24h 복습)`로 담은 문항을 24시간 뒤 1차 복습 큐에 올리고, 1차 통과 시 7일 뒤 최종 확인으로 한 번 더 점검한 뒤 완전 졸업(`✅ 바로 졸업`도 가능)
   - 5대 오답 원인(`단어·어휘`, `문법·조사`, `조건·의도 놓침`, `소리 구분`, `실수·시간 부족`) 태깅 및 원인별 필터·맞춤 팁 제공
4. **실전 풀 모의고사(200문항 · 100분 · 5회) & 미니 모의고사(32문항 · 20분 · 10회 + 랜덤)**:
   - 실제 JPT 파트 비율·난이도 가중치 환산 예상 점수(990점 만점), 파트별 정답률 분석, 응시 이력 그래프
   - 채점 직후 오답(무응답 포함) 자동 오답 노트·24시간 복습 큐 저장, 해설 카드 내 청해 `🔊 음성 다시 듣기`(1.0x/0.8x) 및 인라인 오답 원인 태깅, `📋 결과 요약 복사 (AI 상담용)` 지원
5. **APK ↔ Chrome PWA 클라우드 자동 동기화 & 기기 이중 보관(PWA 보호)**:
   - GitHub 비공개 Gist(`jpt-practice-backup.json`)를 통한 기기 간 자동 백업/복원(토큰·캐시 메타데이터는 백업에서 엄격히 제외)
   - Chrome PWA에서는 `navigator.storage.persist()` 영구 저장소 보호, `localStorage` + IndexedDB(`jpt_practice_vault`) 이중 보관·자동 복구, 백그라운드 `keepalive` 즉시 업로드, 다중 탭 실시간 동기화 지원
   - JSON 백업 파일 다운로드, 클립보드 JSON 복사, 복원 직전 자동 안전 백업 지원
6. **매주 월요일 뮤즈(Muse) 전담 OTA 문제 업데이트**:
   - 매주 월요일 뮤즈가 `main` 브랜치의 `questions.json`(청해 오디오 포함 가능)을 갱신하면 앱 재설치 없이 원격 OTA 동기화로 자동·수동 반영

---

## 설치 및 바로 가기 링크 (`Chan-Kim-test/jpt-practice-app`)
- **안드로이드 APK 다운로드**: https://github.com/Chan-Kim-test/jpt-practice-app/releases/latest
- **Chrome PWA 웹앱 (홈 화면 설치 지원)**: https://chan-kim-test.github.io/jpt-practice-app/
- **앱 기본 내장 OTA 피드 URL**: `https://raw.githubusercontent.com/Chan-Kim-test/jpt-practice-app/main/questions.json`

---

## 실행 및 안드로이드 APK 빌드
```bash
# 의존성 설치 및 검증
npm install
npm run verify

# 웹 자산 빌드(dist/) 및 안드로이드 동기화
npm run build
npx cap sync android

# 안드로이드 Debug APK 빌드 (Android Studio 없이 터미널 빌드)
cd android && ./gradlew -I init.mirror.gradle assembleDebug --no-daemon
# 결과물: android/app/build/outputs/apk/debug/app-debug.apk
# ※ GitHub Releases(v1.0.5+) APK는 Repository Secrets의 고정 릴리스 키스토어로 서명되어 덮어쓰기 업데이트 시 기록과 백업 토큰이 유지됩니다.
```

---

## 매주 월요일 문제 업데이트 운영 (뮤즈 전담)
1. 매주 월요일 신규·보강 문제 업데이트는 **뮤즈(Muse)를 통해서만** `main` 브랜치의 `questions.json`(청해 문항 추가 시 `audio/` + raw GitHub HTTPS `audioUrl` 포함)에 반영합니다. (별도 GitHub Actions 주간 크론이나 `GEMINI_API_KEY` 시크릿은 사용하지 않습니다.)
2. 앱 내부에 원격 OTA 주소(`https://raw.githubusercontent.com/Chan-Kim-test/jpt-practice-app/main/questions.json`)가 **이미 기본 내장**되어 있어, 앱 실행 시(24시간 주기) 또는 화면 아래 **🔄 문제 업데이트 확인** 버튼을 누르면 APK·Chrome PWA 모두 재설치 없이 즉시 반영됩니다.

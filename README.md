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
5. **APK ↔ Chrome PWA 클라우드 자동 동기화 & 안전 백업/복원**:
   - GitHub 비공개 Gist(`jpt-practice-backup.json`)를 통한 기기 간 자동 백업/복원(토큰·캐시 메타데이터는 백업에서 엄격히 제외)
   - JSON 백업 파일 다운로드, 클립보드 JSON 복사, 복원 직전 자동 안전 백업 지원
6. **매주 월요일 청해(Part 1~4 MP3 포함) + 독해(Part 5~8) 자동 OTA 업데이트**:
   - 앱 재설치 없이 `questions.json` 및 `audio/ota-*.mp3` 원격 OTA 동기화로 매주 신규 JPT 8문항 자동 반영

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
```

---

## 매주 월요일 청해+독해 문제 자동 업데이트 설정 (GitHub Actions)
1. 앱 내부에 원격 OTA 주소(`Chan-Kim-test/jpt-practice-app/main/questions.json`)가 **이미 기본 내장**되어 있어 별도 설정이 필요 없습니다.
2. GitHub 저장소 **Settings → Secrets and variables → Actions**에 `GEMINI_API_KEY` 시크릿 1개만 등록합니다.
3. `.github/workflows/weekly-content-update.yml`이 매주 월요일 오전 9시(KST)마다 **Part 1~4 청해(일본어 TTS MP3 합성 포함) + Part 5~8 독해** 총 8문항을 `questions.json`과 `audio/ota-*.mp3`에 자동 커밋·푸시하며, 앱 실행 또는 **🔄 문제 업데이트 확인** 버튼으로 즉시 반영됩니다.

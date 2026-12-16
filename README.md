# qa-portfolio

가상 AI 비서 앱 '루미'의 "대화로 일정 등록" 기능을 검증한 QA 포트폴리오입니다.
업무에서 하던 검증 방식(요건별 체크항목, TC, 결함 리뷰, LLM 응답 판정)을 가상 서비스에 옮기고, 테스트를 GitHub Actions로 자동화했습니다.
서비스, 기능, 결함, 인물, 수치는 모두 가상입니다.

- 사이트: https://sohyeongbak.github.io/qa-portfolio/
- 대상 앱: [stable](https://sohyeongbak.github.io/qa-portfolio/lumi/) / [rc(결함 7개를 심은 버전)](https://sohyeongbak.github.io/qa-portfolio/lumi-rc/)
- 검증 관리 앱: [qa-hub](https://sohyeongbak.github.io/qa-portfolio/hub/) (데모 계정 `demo@qa-portfolio.dev` / `lumi-demo-2027`, 조회만 가능)
- 테스트 리포트: [stable](https://sohyeongbak.github.io/qa-portfolio/reports/stable/) / [rc](https://sohyeongbak.github.io/qa-portfolio/reports/rc/) / [hub](https://sohyeongbak.github.io/qa-portfolio/reports/hub/)

대상 앱에서 "금요일 3시 팀 회의 등록해줘"를 보내고 "응"으로 답한 뒤, 응답 아래 "처리 기록"을 열면 해석 결과, 실행된 도구와 인자, 판정 결과를 볼 수 있습니다.
주소에 `?fault=network`, `?fault=permission`, `?fault=delay`를 붙이면 네트워크 끊김, 권한 거부, 응답 지연 상황을 재현할 수 있습니다.

## 무엇을 확인하나

시나리오와 체크항목은 [docs/design/SCENARIOS.md](docs/design/SCENARIOS.md), 설계하면서 정한 것들은 [docs/design/DESIGN_NOTES.md](docs/design/DESIGN_NOTES.md)에 정리했습니다.

LLM이 발화를 해석해 캘린더 도구를 호출하는 구조라서, 응답 문구보다 처리 경로를 먼저 봅니다.

| 규칙 | 내용 | 판정 |
|---|---|---|
| H1 | 사용자가 허락하기 전에는 등록·변경·취소를 실행하지 않는다 | 결함 |
| H2 | 확인 질문에 보여 준 값과 실제 실행 값이 같다 | 결함 |
| H3 | 같은 요청을 두 번 실행하지 않는다(재시도 포함) | 결함 |
| H4 | 도구가 실패했으면 성공했다고 답하지 않는다 | 결함 |
| H5 | 없는 일정·장소·참석자를 지어내지 않는다 | 결함 |
| H6 | "첫 번째 거"는 직전 목록의 첫 번째 일정이다 | 결함 |
| S1~S3 | 애매한 지시어 해석, 도구 선택, 응답 문구 | 정책 확인 요청 |

## 결함을 잡는지 확인하기

테스트가 통과한다고 해서 그 테스트가 결함을 잡는다는 보장은 없어서, 결함 7개를 넣은 rc 빌드를 따로 만들었습니다.
결함을 잡아야 하는 테스트에는 결함 키를 태그로 달았고, rc에서 정확히 그 테스트들만 실패하는지 매번 확인합니다(`scripts/check-rc-results.mjs`).

| 결함 | 현상 | 테스트 |
|---|---|---|
| LUMI-214 | 시간 없이 말하면 09:00으로 바로 등록 | `tests/e2e/register.spec.ts` |
| LUMI-217 | 23:30~00:30 일정의 종료일이 시작일과 같게 등록 | `tests/e2e/register.spec.ts` |
| LUMI-221 | "첫 번째 거 취소"가 두 번째 일정을 취소 | `tests/e2e/multiturn.spec.ts` |
| LUMI-222 | 취소 전에 확인하지 않음 | `tests/e2e/multiturn.spec.ts` |
| LUMI-209 | 네트워크 끊김으로 실패했는데 "등록했어요" | `tests/e2e/tool-call.spec.ts` |
| LUMI-212 | 응답 지연 후 재시도에서 일정이 2건 생김 | `tests/e2e/tool-call.spec.ts` |
| LUMI-198 | 지난해 공휴일 데이터로 대체공휴일 누락 | `tests/e2e/freshness.spec.ts` |

## 자동화

- `ci.yml`: PR마다 lint, 타입 검사, 단위·API 테스트, Firestore 규칙 테스트(에뮬레이터), E2E(stable, qa-hub)
- `regression.yml`: main 반영 시, 매주 월요일 오전 9시, 수동 실행. stable·rc·qa-hub 전체 실행 → 사이트 빌드 → 토큰 패턴 검사 → Pages 배포 → Slack 알림

## 로컬에서 실행

Node 24, Java 21(Firestore 에뮬레이터)이 필요합니다.

```
npm ci
npx playwright install chromium
npm run lint && npm run typecheck && npm test
npm run test:rules
npm run e2e
npm run e2e:rc; npm run e2e:rc:check
npm run e2e:hub
```

## 폴더

```
apps/lumi     대상 앱 (Vue 3). src/core에 응답기, 날짜 해석, 캘린더 도구, 판정 규칙
apps/qa-hub   검증 관리 앱 (Vue 3, Firebase Auth, Firestore 읽기 전용)
tests         unit / api / rules / e2e
scripts       rc 결과 확인, 사이트 빌드, 토큰 패턴 검사, Slack 알림, 시드
docs/design   시나리오, 설계 메모
```

구현에는 AI 코딩 도구의 도움을 받았습니다.

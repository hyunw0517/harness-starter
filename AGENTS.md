# AGENTS.md — 프로젝트 지도

> 모든 코딩 에이전트(Claude Code, Codex 등)가 세션마다 읽는 문서. **목차 역할만 한다.** 상세는 링크한 문서에 있다.
> 크기 한도 30KB, 경고선 15KB [R-DOC-01]. 넘으면 상세를 `docs/`로 옮긴다.
> 문서에 적은 링크와 저장소 경로는 실제로 있어야 한다. 아직 없는 경로는 "(예정)"을 붙인다 [R-DOC-02].
> 규칙에는 `[R-XXX-00]` 태그를 붙이고 [harness/rules.json](harness/rules.json)에 등록한다 [R-DOC-03].

## 1. 프로젝트

<!-- 하네스 템플릿(harness-starter)에서 시작한 프로젝트. 시작하면 채운다: 한 줄 목적, 스택, 폴더 구조 요약. 상세는 docs/design/ -->

- 목적: (작성 예정)
- 스택: (작성 예정) — 템플릿 기본 가정은 NestJS(backend/) + Next.js(frontend/) + Prisma. 다르면 harness.config.json의 packages·routeGuards·guards를 바꾼다.

## 2. 먼저 읽을 문서

| 작업 | 먼저 읽기 |
|---|---|
| 모든 작업 | 이 문서 → [docs/plan.md](docs/plan.md)의 "처리할 작업" |
| 기능 구현 | [docs/design/features.md](docs/design/features.md)의 해당 장 |
| 규칙·검증·hook이 왜 이렇게 동작하나 | [docs/harness.md](docs/harness.md) |
| 설계 문서를 바꿨을 때 | [docs/design/changelog.md](docs/design/changelog.md)에 기록 |

## 3. 지켜야 하는 규칙

각 규칙 옆 괄호는 그 규칙을 **무엇이 강제하는지**다. "판단"이라고 적힌 규칙만 에이전트의 판단에 맡겨진다.

### 구조

<!-- 프로젝트 구조가 정해지면 금지할 의존 방향을 한 줄씩 적고, harness.config.json boundaries에 같은 내용을 선언한다. 예: harness/examples/intranet.config.json -->

- [R-ARCH-01] 모듈 사이 의존 방향은 harness.config.json `boundaries`에 선언한 대로 지킨다. 막힌 import가 필요하면 구조를 바꾸지 말고 먼저 사용자에게 묻는다. (검사: import-boundaries)
  - (프로젝트 규칙 예: "핵심 모듈은 애드온을 import하지 않는다", "기능 폴더끼리 서로 import하지 않는다")
- [R-ARCH-02] 경계 설정에 `requireClassified: true`를 켰으면, 새 모듈 폴더를 만들 때 boundaries 규칙에 분류해 넣는다(규칙이 필요 없으면 `unrestricted`에 이유와 함께). 어느 쪽인지 정해지지 않았으면 사용자에게 묻는다. (검사: import-boundaries)

### 보안

- [R-AUTH-01] 새 API 라우트에는 `@Roles(...)` 또는 `@IsPublic()`을 붙인다. 로그인만 되면 되는 본인 계정용 라우트라 둘 다 필요 없으면 harness.config.json `routeGuards.allowlist`에 이유와 함께 등록한다. (검사: route-guards, 테스트: roles-coverage e2e)
- [R-SEC-01] `.env`와 `package-lock.json`은 고치지 않는다. 새 환경 변수는 `.env.example`에 추가하고 사용자에게 알린다. (hook이 막음)

### DB

- [R-DB-01] 이미 만든 마이그레이션 파일은 고치지 않는다. 스키마를 고치고 새 마이그레이션을 만든다. (hook이 막음)
- [R-DB-02] `prisma migrate reset`, `prisma db push`처럼 되돌릴 수 없는 명령은 사용자가 실행한다. (hook이 막음)

### 검증과 git

- [R-VER-01] 응답을 끝내기 전 Stop hook이, 커밋 전 pre-commit이 `node harness/verify.mjs`를 돌린다. 실패하면 고친다. 이번 작업 범위 밖의 실패면 고치지 말고 보고한다. (hook·git hook)
- [R-GIT-01] `--no-verify`와 강제 푸시를 쓰지 않는다. (hook이 막음)

### 판단에 맡기는 규칙

- [R-PROC-01] 권한·승인 조건·데이터 구조처럼 업무 동작을 바꾸는 결정은 임의로 확정하지 않고 묻는다. UI 배치처럼 업무와 무관한 결정은 스스로 한다. (판단)
- [R-PROC-02] 코드에서 확인되지 않는 내용을 문서에 쓰지 않는다. 함수·파일 이름은 열어서 확인한다. (판단)
- [R-PROC-03] 세션을 끝낼 때 `/devlog`로 기록하고 [docs/plan.md](docs/plan.md)의 "처리할 작업"을 갱신한다. 다음 세션은 그 목록에서 시작한다. (판단)

## 4. 작업 방식

1. 시작: SessionStart hook이 처리할 작업·최근 커밋·하네스 상태를 보여 준다. 그중 하나를 고른다.
2. 구현 순서: 요구사항 확인 → DB 모델 → API → 동작 확인 → 프론트 → 예외 처리 → 테스트.
3. 새 라이브러리·구조는 도입 전에 필요한 이유, 대안, 복잡도 증가를 먼저 적는다.
4. 같은 실수를 두 번 하면 규칙으로 만들고, 가능하면 검사로 만든다 ([docs/harness.md](docs/harness.md) 3장).
5. 끝: 검증 통과 → devlog 기록 → 처리할 작업 갱신. 커밋은 사용자가 요청할 때만.

## 5. 명령

| 명령 | 용도 |
|---|---|
| `node harness/verify.mjs` | 전체 검증 (하네스 검사 + 각 패키지 typecheck·lint:check·test) |
| `node harness/verify.mjs --quick` | 하네스 검사만 |
| `npm run harness:test` | 하네스 자체 테스트 |
| `node harness/install-git-hooks.mjs` | pre-commit 연결 (git init 후 한 번) |

## 6. 과설계 방지

포트폴리오 프로젝트다. Kubernetes, MSA, Kafka, CQRS, Event Sourcing, 별도 Shared Package는 기능이 요구하기 전에는 도입하지 않는다. 목표는 "설명할 수 있는 구조 + 실제로 동작하는 기능 + 배포 가능한 결과물"이다.

# harness-starter

[![verify](https://github.com/hyunw0517/harness-starter/actions/workflows/verify.yml/badge.svg)](https://github.com/hyunw0517/harness-starter/actions/workflows/verify.yml)

코딩 에이전트(Claude Code, Codex)와 함께 일하는 저장소에 붙이는 **하네스(작업 환경) 템플릿**. 규칙을 문서에 적는 데서 끝내지 않고, 규칙마다 무엇이 강제하는지를 대장에 기록하고 검사·hook·git hook으로 옮긴다.

- 기본 가정: NestJS(backend/) + Next.js(frontend/) + Prisma. 다른 스택은 `harness/harness.config.json`만 바꾼다.
- 앱 코드는 없다. 새 프로젝트에 복사해서 시작한다.
- 외부 패키지 없음. Node.js 표준 모듈만 쓴다(`npm install` 전, 빈 프로젝트에서도 동작).

버전과 이력: [harness/CHANGELOG.md](harness/CHANGELOG.md) · 설계 문서: [docs/harness.md](docs/harness.md)

## 해결하려는 문제

에이전트에게 규칙을 알려 주는 가장 쉬운 방법은 AGENTS.md·CLAUDE.md에 적는 것이다. 하지만 이 방법은 **에이전트가 문서를 다 읽고 끝까지 기억한다**는 가정에 기댄다. 실제로는 이 가정이 자주 깨진다.

| 현상 | 결과 |
|---|---|
| 긴 세션, 컨텍스트 압축, 다른 에이전트로 교체 | 문서에만 있는 규칙이 조용히 사라진다 |
| 코드가 바뀌어도 문서는 그대로 | 에이전트가 없는 경로·옛 구조를 근거로 작업한다(문서 드리프트) |
| 에이전트가 검증을 잊고 "완료"를 보고 | 타입 오류·lint 오류가 다음 세션으로 넘어간다 |
| 되돌릴 수 없는 명령(`prisma migrate reset`, 강제 푸시) | 한 번의 실수가 데이터·이력 손실로 이어진다 |
| 새 세션은 이전 세션을 모른다 | 사람이 매번 "어디까지 했는지" 설명해야 한다 |

## 구조: 지시 · 강제 · 되먹임

```mermaid
flowchart LR
    subgraph I["① 지시 Instruction — 알려 준다"]
        A["AGENTS.md<br/>목차 + [R-XXX-00] 규칙"]
        C["CLAUDE.md · docs/"]
        S["skill<br/>devlog · harness"]
    end
    subgraph E["② 강제 Enforcement — 잊어도 지켜지게 한다"]
        R["rules.json<br/>규칙 대장"]
        K["검사 8종<br/>harness/checks"]
        G["PreToolUse hook<br/>편집·명령 가드"]
        P["pre-commit · CI"]
    end
    subgraph F["③ 되먹임 Feedback — 결과를 돌려준다"]
        T["Stop hook<br/>검증 실패 시 끝내지 못함"]
        SS["SessionStart hook<br/>처리할 작업·최근 커밋 주입"]
    end
    A -- "태그 ↔ 대장 일치 검사" --> R
    R -- "enforcedBy" --> K & G & P
    K --> T
    T -- "실패 내용" --> A
    SS -- "다음 세션 시작점" --> A
```

| 층 | 구성 | 하는 일 |
|---|---|---|
| 지시 | AGENTS.md, CLAUDE.md, docs/, skill 2개 | 규칙을 `[R-영역-번호]` 태그로 적고, 상세는 docs/로 나눈다 |
| 강제 | 규칙 대장(rules.json), 검사 8종, 편집·명령 가드 hook, pre-commit, CI | 규칙마다 "무엇이 강제하나"(check / hook / git-hook / test / manual)를 적고 실제로 막는다 |
| 되먹임 | Stop hook, SessionStart hook | 검증에 실패하면 응답을 끝내지 못하게 하고, 다음 세션에 할 일을 넘긴다 |

핵심은 **규칙 대장**이다. 문서의 규칙 태그와 대장이 어긋나면 검사가 실패하고, 판단에만 맡긴 규칙(manual) 수는 매번 "하네스 부채"로 보고된다.

```text
✓ 규칙 대장 — 규칙 14개 · 자동 강제 11개 · 판단에만 맡긴 규칙 3개
```

## 단순 프롬프트 템플릿과 무엇이 다른가

| | 프롬프트·지시 문서 템플릿 | harness-starter |
|---|---|---|
| 규칙 전달 | 문서에 적는다 | 문서에 적고, 대장에 등록하고, 강제 수단을 연결한다 |
| 규칙을 잊었을 때 | 그대로 진행된다 | 검사·hook이 막거나 Stop hook이 응답을 끝내지 못하게 한다 |
| 문서와 코드가 어긋날 때 | 사람이 발견할 때까지 남는다 | doc-links·doc-paths가 깨진 링크·없는 경로를 잡는다 |
| 규칙이 잘못됐을 때 | 알기 어렵다 | 하네스 자체가 테스트가 있는 코드라 오탐·누락을 재현하고 고칠 수 있다 |
| 세션 간 인수인계 | 사람이 설명한다 | SessionStart hook이 docs/plan.md의 처리할 작업을 넣어 준다 |
| 발전 방법 | 문장을 고친다 | 적용한 프로젝트에서 배운 것을 버전으로 되돌린다(CHANGELOG의 "배운 것") |

## 주요 기능

### 검사 8종 (`node harness/verify.mjs`)

| id | 규칙 | 보는 것 | 기본 |
|---|---|---|---|
| agents-size | R-DOC-01 | AGENTS.md·CLAUDE.md 크기 한도(자동 로드 문서가 잘리지 않게) | 켜짐 |
| doc-links | R-DOC-02 | 문서의 상대 링크가 실제 파일을 가리키는지 | 켜짐 |
| doc-paths | R-DOC-02 | 문서에 백틱으로 쓴 저장소 경로가 실제로 있는지, 계획이면 "(예정)" 표시 | 켜짐 |
| rules-registry | R-DOC-03 | 문서의 규칙 태그 ↔ rules.json 대장, 강제 수단이 실제로 있는지 | 켜짐 |
| import-boundaries | R-ARCH-01·02 | 선언한 모듈 사이 import 방향, 분류되지 않은 새 모듈 | 켜짐(경계 선언 전에는 경고만) |
| route-guards | R-AUTH-01 | NestJS 라우트마다 권한 데코레이터(`@Roles`/`@IsPublic`) | 켜짐(컨트롤러가 없으면 건너뜀) |
| api-docs | 예: R-DOC-04 | 라우트마다 `@ApiOperation`, 컨트롤러마다 `@ApiTags` | 선택(`apiDocs` 설정 시) |
| comment-style | 예: R-DOC-05 | 코드 주석의 결정 날짜·"사용자 결정"·문서 장 번호 같은 이력 표식 | 선택(`commentStyle` 설정 시) |

### Claude Code hook 4종

| 시점 | 하는 일 |
|---|---|
| SessionStart | 처리할 작업, 마지막 devlog 제목, 최근 커밋 5개, `verify --quick` 결과를 세션 맥락에 넣는다 |
| PreToolUse (Edit 계열) | `.env`·lock 파일, 이미 있는 마이그레이션 수정을 막거나(deny) 사용자에게 묻는다(ask) |
| PreToolUse (Bash) | DB 초기화·`db push`·검증 우회·강제 푸시는 막고, hard reset·전체 되돌리기·삭제 SQL은 묻는다 |
| Stop | 바뀐 파일이 있으면 하네스 검사 + 바뀐 패키지의 typecheck·lint:check. 실패하면 응답을 끝내지 못하게 한다(같은 상태는 다시 돌리지 않음, 무한 반복 방지) |

### 그 밖에

- **skill**: `/devlog`(세션 기록 + 처리할 작업 갱신), `/harness`(점검, 규칙 추가·조정, 문서 정리, 템플릿 반영)
- **pre-commit**: Stop hook과 같은 `verify --stop`. Claude Code 밖(직접 커밋, 다른 에이전트)에서도 같은 관문을 지난다
- **템플릿**: 패키지 검증 스크립트 예시([harness/templates/package-scripts.md](harness/templates/package-scripts.md)), `@Roles` 누락을 런타임으로 확인하는 e2e 테스트([harness/templates/roles-coverage.e2e-spec.ts](harness/templates/roles-coverage.e2e-spec.ts))
- **CI**: push·PR마다 `verify:quick`과 하네스 테스트를 Ubuntu·Windows × Node 22·24·26에서 돌린다

## 지원 범위

| 기능 | Claude Code | Codex | 사람·기타 에이전트 |
|---|---|---|---|
| AGENTS.md 지시·규칙 | ✓ (CLAUDE.md가 `@AGENTS.md`로 가져온다) | ✓ (AGENTS.md를 직접 읽는다) | 문서로 읽는다 |
| `node harness/verify.mjs` 검사 | ✓ | ✓ (명령으로 실행) | ✓ |
| pre-commit 검증 | ✓ | ✓ | ✓ |
| SessionStart · Stop · 편집 가드 · 명령 가드 hook | ✓ | ✗ | ✗ |
| skill(`/devlog`, `/harness`) | ✓ | ✗ | ✗ |

hook과 skill은 Claude Code 설정(.claude 폴더)으로만 연결된다. Codex에서는 지시(AGENTS.md)와 pre-commit·CI가 공통 관문이다.

## 요구사항

- Node.js 22 이상 (CI: 22 · 24 · 26)
- git (Stop hook의 변경 감지와 pre-commit에 쓴다. 없으면 Stop hook은 하네스 검사만 한다)
- hook·skill을 쓰려면 Claude Code
- OS: Windows, Linux (CI 매트릭스에 포함). macOS는 CI에 넣지 않았다

## 새 프로젝트에 적용

```bash
# 1. 이 저장소를 새 프로젝트 이름으로 복사한다(clone 후 .git 폴더 삭제. 템플릿 저장소로 설정돼 있으면 GitHub의 "Use this template")
# 2. 새 폴더에서
node harness/install-claude.mjs     # hook·skill을 .claude/에 설치 (Claude Code를 쓸 때)
git init
node harness/install-git-hooks.mjs  # pre-commit 연결 (core.hooksPath = harness/git-hooks)
npm run verify:quick                # 하네스 검사
npm run harness:test                # 하네스 자체 테스트
```

그다음 할 일은 [docs/plan.md](docs/plan.md)의 "처리할 작업"에 있다. Claude Code는 세션을 시작할 때 이 목록을 보고 시작한다.

1. AGENTS.md 1장(목적·스택)을 채운다.
2. backend·frontend의 package.json에 `typecheck`·`lint:check`·`test` 스크립트를 넣는다([harness/templates/package-scripts.md](harness/templates/package-scripts.md)). 없으면 경고만 내고 건너뛴다.
3. 모듈 구조가 정해지면 `harness/harness.config.json`의 `boundaries`를 선언한다.
4. 코드가 생기면 `required: true`를 켜서 "검사할 파일 0개"를 실패로 바꾼다.

**이미 진행 중인 프로젝트**에는 harness/ 폴더만 복사하고, 기존 규칙 문장에 태그를 붙여 rules.json에 등록한다. `npm run verify:quick`이 어긋난 곳을 알려 준다. 기존 lint 오류가 남아 있으면 `stopHook.scripts`를 패키지별로 낮춰서 시작한다(예: `{ "backend": ["typecheck"] }`).

## 실행

| 명령 | 용도 |
|---|---|
| `npm run verify` | 전체: 하네스 검사 + 각 패키지 typecheck·lint:check·test |
| `npm run verify:quick` | 하네스 검사만 (CI, SessionStart) |
| `node harness/verify.mjs --stop` | 바뀐 패키지만, `stopHook.scripts` 설정대로 (Stop hook, pre-commit) |
| `node harness/verify.mjs --only=doc-links,doc-paths` | 특정 검사만 |
| `node harness/verify.mjs --json` | 결과를 JSON으로 |
| `npm run harness:test` | 하네스 자체 테스트 (`node --test`) |
| `node harness/install-claude.mjs --force` | 원본(harness/claude/)을 고친 뒤 .claude/에 다시 설치 |

종료 코드는 통과 0, 실패 1이다.

## 설정 바꾸기

설정은 [harness/harness.config.json](harness/harness.config.json) 하나, 규칙 대장은 [harness/rules.json](harness/rules.json)이다. 실제 프로젝트 설정 전체는 [harness/examples/intranet.config.json](harness/examples/intranet.config.json)에 있다.

| 키 | 바꾸는 것 |
|---|---|
| `packages`, `packageScripts` | 검증할 패키지 폴더와 실행할 스크립트 |
| `stopHook.scripts`, `stopHook.watch` | Stop hook·pre-commit에서 돌릴 스크립트(패키지별 지정 가능), 변경을 감시할 경로 |
| `sessionStart` | 처리할 작업을 읽을 파일·섹션 이름, devlog 위치(파일 또는 폴더), 글자 수 상한 |
| `agentsSize` | 자동 로드 문서의 크기 한도·경고선 |
| `docs` | 검사할 문서 위치, 경로로 볼 접두어, 검사에서 뺄 이력 문서(`/`로 끝나면 폴더째) |
| `boundaries` | 소스 루트별 모듈 의존 금지 규칙(`forbidden`), 별칭, `requireClassified`, `unrestricted`, `required` |
| `routeGuards` | 컨트롤러 위치·파일 이름, 권한 데코레이터 이름, 예외(`allowlist`, 이유 필수). 백엔드가 없으면 항목을 지운다 |
| `apiDocs`, `commentStyle` | 선택 검사를 켠다(설정이 없으면 건너뜀) |
| `guards` | 편집 가드(`protectedFiles`, `immutableIfExists`)와 명령 가드(`bash`)의 패턴·`decision`(deny/ask)·이유 |

규칙을 추가할 때는 AGENTS.md에 `[R-영역-번호]` 태그로 한 줄 쓰고, rules.json에 강제 수단과 함께 등록한다. 둘이 어긋나면 rules-registry가 실패한다. 절차는 [docs/harness.md](docs/harness.md) 3장.

## 적용 사례: 인트라넷 프로젝트

이 템플릿은 NestJS(핵심/애드온 모듈 구조) + Next.js 인트라넷 프로젝트에 적용하면서 다듬었다. 적용 당시 백엔드는 컨트롤러 24개·라우트 134개·소스 214개였다. 버전별 상세는 [harness/CHANGELOG.md](harness/CHANGELOG.md)의 "배운 것".

| 버전 | 발견한 것 | 템플릿에 되돌린 것 |
|---|---|---|
| v0.2 | route-guards가 라우트 8개를 잡았다. 모두 문서에만 예외로 적혀 있던 본인 계정용 라우트였다 | 문서 속 예외를 설정 파일의 명시적 `allowlist`(이유 필수)로 옮기게 했다 |
| v0.2 | 의존 금지 규칙을 처음 넓게 잡았더니 정상 코드 6건이 걸렸다 | "검사 범위는 문서의 규칙 문장과 정확히 같아야 한다" — 확정 안 된 규칙은 후보(`$candidateBoundaries`)로만 남긴다 |
| v0.3 | doc-paths 오류 16건 중 대부분이 `backend/audit` 같은 git 브랜치 이름(오탐)이었다 | 확장자가 있거나 `/`로 끝나는 토큰만 경로로 보게 좁혔다 |
| v0.4 | 새 애드온 모듈을 경계 설정에 넣지 않았더니 의존 검사가 **아무 오류 없이 통과**했다 | `requireClassified`: 분류되지 않은 모듈을 오류로 |
| v0.4 | `.env`·적용 전 마이그레이션을 deny로 두니 정상 작업이 막혔다 | 가드 규칙마다 `decision: "ask"` |
| v0.5 | Swagger 설명 문자열 속 `"[start, end)"`가 파서의 괄호 계산을 망가뜨려 라우트 5개가 검사에서 빠져 있었다. 새 검사(api-docs)의 라우트 수가 맞지 않아 발견 | 문자열 리터럴을 가린 뒤 파싱, 검사 결과에 "본 라우트 수"를 남기고 0개면 실패(`required`) |

얻은 원칙: 정적 검사의 오탐보다 위험한 것은 **조용한 누락**이다. 검사는 통과 여부뿐 아니라 자기가 실제로 무엇을 몇 개 봤는지 보고해야 한다.

## 한계

hook은 에이전트의 실수를 줄이는 **보조적인 작업 제어 수단이지 보안 경계가 아니다.** 명령 가드는 명령 문자열의 정규식이라 별칭·스크립트·다른 표기로 우회될 수 있고, 가드 hook이 오류로 끝나면 막지 않는다(fail-open). 검사는 TypeScript 컴파일러가 아니라 정규식·줄 단위 파서라 상속·조합한 데코레이터 등을 놓칠 수 있다. 목록과 대응은 [docs/harness.md](docs/harness.md) 9장.

## 알아 둘 것

- hook·skill의 원본은 harness/claude/에 있다. .claude 폴더는 설치본이므로, 고칠 때는 원본을 고치고 `node harness/install-claude.mjs --force`로 다시 설치한다.
- hook 명령은 `node "$CLAUDE_PROJECT_DIR/harness/hooks/..."` 형식이다. Windows에서 hook이 "파일을 찾을 수 없다"로 실패하면 harness/claude/settings.json의 명령을 `node harness/hooks/...`(상대 경로)로 바꾸고 다시 설치한다.
- 이 README의 CI 배지는 원본 저장소를 가리킨다. 복사한 프로젝트에서는 주소를 바꾸거나 지운다.
- 템플릿을 발전시키는 절차(프로젝트에서 배운 것을 되돌리기)는 [docs/harness.md](docs/harness.md) 8장.

## 라이선스

[MIT License](LICENSE)

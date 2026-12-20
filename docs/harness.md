# 하네스 설계

> 이 저장소의 에이전트 작업 환경(하네스)이 어떻게 구성됐고 왜 그렇게 만들었는지. 이 하네스는 범용 템플릿(harness-starter)에서 왔고, 프로젝트마다 적용하면서 발전시킨다(8장). 규칙 목록 자체는 [AGENTS.md](../AGENTS.md) 3장과 [harness/rules.json](../harness/rules.json).

## 1. 세 층

| 층 | 역할 | 이 저장소에서 |
|---|---|---|
| 지시 | 에이전트가 알아야 할 것을 알려 준다 | `AGENTS.md`(목차), `CLAUDE.md`, docs/, skill |
| 강제 | 에이전트가 잊어도 규칙이 지켜지게 한다 | harness/checks/(검사), PreToolUse hook(막기), pre-commit |
| 되먹임 | 결과를 확인해 에이전트에게 돌려준다 | Stop hook(검증 실패 시 끝내지 못함), SessionStart hook(이전 세션 상태) |

지시만 있는 하네스는 에이전트가 문서를 다 읽고 다 기억한다는 가정에 기대는데, 이 가정은 긴 세션·컨텍스트 압축·다른 에이전트 사용에서 깨진다. 그래서 **규칙마다 "무엇이 강제하나"를 대장(rules.json)에 적고, 검사(rules-registry)가 그 대장과 문서가 맞는지 확인한다.** 판단에만 맡긴 규칙(manual) 수는 매번 보고되는 하네스 부채다.

## 2. 구성 지도

```text
AGENTS.md                      목차 + 규칙 요약 ([R-XXX-00] 태그)
CLAUDE.md                      @AGENTS.md + Claude 전용(skill, hook 설명)
docs/
├── plan.md                    처리할 작업 = 세션 간 인수인계 (SessionStart가 읽음)
├── devlog.md                  결정 이유·시행착오 (포트폴리오 원자료)
├── harness.md                 이 문서
└── design/                    기능 상세(features.md), 변경 이력(changelog.md)
harness/
├── verify.mjs                 검증 진입점 (사람·hook·pre-commit 공용)
├── harness.config.json        구조 설정 (모듈 경계, 예외 목록, 막을 명령)
├── examples/                  실제 프로젝트에서 쓴 설정 예시
├── CHANGELOG.md               템플릿 자체의 버전 기록
├── rules.json                 규칙 대장
├── checks/                    하네스 검사 8종 (기본 6 + 설정이 있을 때만 도는 선택 2)
├── hooks/                     Claude Code hook 4종
├── git-hooks/pre-commit
├── claude/                    .claude/의 원본 (settings.json, skills/) → install-claude.mjs로 설치
├── templates/                 프로젝트 코드가 생기면 복사해 쓰는 것
└── tests/                     하네스 자체 테스트 (node --test)
.github/workflows/verify.yml   CI: push·PR마다 verify --quick + 하네스 테스트 (Ubuntu·Windows × Node 22·24·26)
.claude/                       설치본. 템플릿 저장소에는 없고, 적용한 프로젝트에서 install-claude.mjs가 만든다(git에 올린다)
├── settings.json              hook 연결
└── skills/                    devlog, harness
```

외부 패키지 없이 Node 표준 모듈만 쓴다. 빈 프로젝트에서도, `npm install` 전에도 동작해야 하기 때문이다.

## 3. 규칙의 생애

```text
실수 발견 ─▶ 규칙으로 적기 ─▶ 대장에 등록 ─▶ 강제 수단 고르기 ─▶ 테스트
             (AGENTS.md 태그)   (rules.json)    check > hook > test > manual
```

1. 같은 실수가 두 번 나오면 규칙 후보다. 한 번은 사고, 두 번은 구조 문제다.
2. AGENTS.md(또는 docs/design/)에 `[R-영역-번호]` 태그와 함께 한 줄로 적는다.
3. harness/rules.json에 등록한다. 태그와 대장이 어긋나면 rules-registry가 실패한다.
4. 강제 수단을 고른다. 위에서부터 가능한 것을 쓴다.
   - **check**: 파일만 보고 판정할 수 있으면 (구조, 이름, 데코레이터). 가장 싸고 빠르다.
   - **hook**: 행동 자체를 막아야 하면 (특정 파일 수정, 특정 명령).
   - **test**: 실행해 봐야 알면 (실제 등록된 라우트, 동시성).
   - **manual**: 판단이 필요하면. 왜 자동화하지 않았는지 reason을 남긴다.
5. 새 검사를 만들었으면 harness/tests/에 테스트를 붙인다. 하네스가 틀리면 에이전트가 엉뚱한 것을 고친다.

## 4. 검사 목록

| id | 규칙 | 보는 것 |
|---|---|---|
| agents-size | R-DOC-01 | AGENTS.md·CLAUDE.md 크기 |
| doc-links | R-DOC-02 | 문서의 상대 링크가 실제 파일을 가리키는지 |
| doc-paths | R-DOC-02 | 문서에 백틱으로 적은 저장소 경로가 실제로 있는지 (문서 드리프트). 계획 중이면 "(예정)" 표시 |
| rules-registry | R-DOC-03 | 태그 ↔ 대장 일치, 강제 수단 존재, manual 규칙 수 |
| import-boundaries | R-ARCH-01, R-ARCH-02 | 소스 루트(백엔드 src, 프론트 features 등)마다 선언한 모듈 사이 import 방향. 선언 전에는 경고. `requireClassified: true`면 규칙(from/to)이나 `unrestricted`(이유 포함)에 없는 모듈을 오류로 — 새 모듈을 경계 설정에 넣지 않으면 그 모듈의 import가 조용히 검사에서 빠지기 때문 |
| route-guards | R-AUTH-01 | 컨트롤러의 모든 라우트에 권한 데코레이터가 있는지 (정적) |

route-guards는 소스 줄을 읽는 정적 검사라 상속이나 데코레이터 조합을 놓칠 수 있다. 그래서 같은 규칙을 런타임으로 확인하는 테스트 템플릿(harness/templates/roles-coverage.e2e-spec.ts)을 함께 둔다. 두 검사는 예외 목록을 같은 파일(harness.config.json)에서 읽는다.

**대상을 못 찾았을 때.** 코드를 읽는 검사(import-boundaries·route-guards·api-docs)는 파일이 하나도 없으면 "아직 코드가 없다"로 보고 건너뛴다. 프로젝트 초기에는 맞지만, 코드가 생긴 뒤에는 폴더·파일 이름 규칙이 바뀌어도 ✓를 띄운 채 아무것도 보지 않게 된다. 코드가 생기면 그 설정에 `required: true`를 넣어 파일 0개를 실패로 바꾼다. 컨트롤러 파일은 있는데 라우트를 하나도 못 읽으면(파서가 형식을 못 읽는 것) 설정과 상관없이 실패한다.

### 선택 검사 (설정이 있을 때만 돈다)

| id | 예시 규칙 | 보는 것 | 켜는 법 |
|---|---|---|---|
| api-docs | R-DOC-04 | 라우트마다 `@ApiOperation`, 컨트롤러마다 `@ApiTags` (Swagger 문서 누락). `@ApiExcludeEndpoint`·`@ApiExcludeController`는 뺀다 | `apiDocs` 설정 추가 |
| comment-style | R-DOC-05 | 코드 주석에 결정 날짜·"누가 정했나"·설계 문서 장 번호 같은 이력 표식 (에이전트가 주석을 결정 기록처럼 쓰는 일이 잦다). 문자열 안은 보지 않는다 | `commentStyle` 설정(대상 폴더·패턴) 추가 |

켤 때는 AGENTS.md에 규칙 한 줄을 `[R-...]` 태그와 함께 쓰고 rules.json에 강제 수단으로 등록한다(rules-registry가 짝을 확인한다). 설정 예시는 harness/examples/intranet.config.json.

**문서 제외와 devlog.** `docs.exclude`에 `/`로 끝나는 항목을 쓰면 폴더째 뺀다(예: 주 단위 파일로 나눈 devlog 폴더). 세션 시작 hook의 `sessionStart.devlog`도 폴더를 주면 README.md를 뺀 이름순 마지막 파일을 읽는다.

## 5. hook

| hook | 하는 일 | 설계 이유 |
|---|---|---|
| SessionStart | plan.md "처리할 작업", 마지막 devlog 제목, 최근 커밋 5개, `verify --quick` 결과를 맥락에 넣는다 | 새 세션은 이전 세션을 모른다. 사람이 매번 설명하지 않아도 같은 지점에서 시작하게 한다 |
| PreToolUse (Edit 계열) | `.env`·lock 파일, 이미 있는 마이그레이션 수정을 막는다 (exit 2). 규칙마다 `decision: "ask"`를 주면 막지 않고 사용자 확인 창을 띄운다(기본 deny) | 문서로 "하지 마라"를 쓰는 것보다 확실하다. 정상 작업에서도 고쳐야 하는 파일(예: 적용 전 `--create-only` 마이그레이션, 설정 값)은 막으면 우회를 찾게 되므로 ask |
| PreToolUse (Bash) | DB 초기화·검증 우회·강제 푸시는 막고(deny), hard reset 등은 사용자에게 묻는다(ask) | 되돌릴 수 없는 명령만 대상으로 한다. 너무 많이 막으면 우회 방법을 찾게 된다 |
| Stop | 감시 대상 파일이 바뀌었으면 하네스 검사 + 바뀐 패키지의 typecheck·lint:check. 실패하면 `decision: block` | 에이전트가 검증을 잊어도 끝낼 수 없다 |

Stop hook이 비용을 아끼는 방법:
- 바뀐 파일이 없으면(질문·설명만 한 턴) 아무것도 돌리지 않는다.
- 바뀐 파일과 수정 시각의 지문이 마지막 통과 때와 같으면 다시 돌리지 않는다(.claude/harness-state.json, git 제외).
- `stop_hook_active`면 통과시켜 무한 반복을 막는다. 고칠 수 없는 실패는 보고하고 끝내라고 안내한다.
- 테스트(특히 e2e)는 느리고 DB가 필요해서 Stop hook에 넣지 않았다.

## 6. 하지 않기로 한 것

- **ESLint 플러그인으로 구조 규칙 만들기**: 편집기에 바로 보이는 장점이 있지만, 빈 프로젝트에서 동작하지 않고 의존성이 생긴다. import-boundaries는 독립 스크립트로 두고, 필요해지면 같은 설정으로 `no-restricted-imports`를 추가한다.
- **CI에서 패키지 검증까지 돌리기**: 템플릿 저장소의 CI(.github/workflows/verify.yml)는 하네스 검사(`--quick`)와 하네스 테스트만 돈다. 앱 코드가 생긴 프로젝트는 `npm install` 단계를 넣고 `node harness/verify.mjs`(typecheck·lint:check·test 포함)로 바꾸면 된다. pre-commit·Stop hook과 같은 진입점이라 판정이 어긋나지 않는다.
- **모든 실수를 hook으로 막기**: 막는 대상이 늘면 정상 작업도 막히고, 에이전트가 우회를 학습한다. 되돌릴 수 없는 것만 막는다.

## 7. 새 프로젝트에 적용하기

1. 템플릿 저장소를 새 프로젝트 이름으로 복사한다(GitHub 템플릿 저장소로 설정돼 있으면 "Use this template", 아니면 clone 후 .git 폴더 삭제). 로컬 사본을 복사할 때는 .claude/harness-state.json(하네스 상태 파일)도 뺀다.
2. `node harness/install-claude.mjs`, `git init`, `node harness/install-git-hooks.mjs`
3. AGENTS.md 1장(목적·스택)을 채운다.
4. 코드 구조가 정해지면 harness.config.json `boundaries`·`routeGuards`를 채운다. harness/examples/에 비슷한 프로젝트 설정이 있으면 가져온다.
5. 새 규칙은 처음에 manual로 두어도 된다. 위험한 것부터 check·hook으로 바꾼다.

이미 진행 중인 프로젝트(기존 AGENTS.md가 있는 경우)에는 harness/ 폴더만 복사하고, 기존 규칙 문장에 태그를 붙여 rules.json에 등록한다. `node harness/verify.mjs --quick`이 어긋난 곳을 알려 준다.

## 8. 템플릿 발전시키기

프로젝트를 할 때마다 하네스가 한 번씩 시험받는다. 거기서 배운 것을 템플릿에 되돌린다.

```text
프로젝트 작업 중 ─▶ devlog에 "(하네스 개선)" 표시 ─▶ 프로젝트 마무리·중간 점검 때 모아서
                                                       │
템플릿 harness/CHANGELOG.md 새 버전 ◀── 일반화해서 템플릿에 반영 ◀┘
```

- **되돌릴 것**: 검사의 버그·오탐, 여러 프로젝트에 통할 새 검사·hook 패턴, 쓸모가 증명된 절차(skill 수정).
- **되돌리지 않을 것**: 그 프로젝트의 모듈 이름·업무 규칙. 대신 설정 전체를 harness/examples/<프로젝트>.config.json으로 남긴다.
- 템플릿에 반영할 때는 그 변경을 확인하는 테스트를 harness/tests/에 같이 넣는다. 템플릿 버전을 올리고 "어느 프로젝트에서 무엇을 배웠는지"를 CHANGELOG에 적는다.
- 프로젝트는 시작할 때의 템플릿 버전을 harness/CHANGELOG.md로 알 수 있다. 템플릿이 많이 바뀌었으면 harness/checks/, hooks/, tests/만 새 버전으로 덮어쓰고(설정·규칙 대장은 그대로) 테스트를 돌린다.

## 9. 한계와 보안 경계

**hook은 작업 제어 수단이지 보안 경계가 아니다.** 에이전트가 실수로 되돌릴 수 없는 일을 하지 않게 하는 안전띠다. 의도적인 우회는 막지 못하고, 막으려고 만든 것도 아니다. 비밀값·운영 DB·배포 권한은 OS 권한, 별도 계정, 브랜치 보호, 비밀값 관리 도구로 지킨다.

| 한계 | 예 | 대응 |
|---|---|---|
| Bash 가드는 명령 문자열의 정규식이다 | 별칭·스크립트 파일·`sh -c "$(...)"`·변수로 조합한 명령, 다른 표기(`git commit -n`은 `--no-verify`와 같지만 잡지 않는다) | 오탐을 줄이려고 좁게 잡았다. 마지막 관문은 pre-commit과 원격의 브랜치 보호 |
| 편집 가드는 Edit 계열 도구만 본다 | Bash로 `echo ... > .env`를 하면 편집 가드를 거치지 않는다 | Bash 가드에 패턴을 더할 수 있지만 완전하지 않다 |
| 편집 가드의 경로 비교는 대소문자를 구분한다 | Windows에서 `.ENV`는 같은 파일이지만 패턴에 걸리지 않는다 | 필요하면 패턴에 `[eE][nN][vV]`처럼 대소문자를 모두 적는다 |
| hook이 실패하면 막지 않는다(fail-open) | harness.config.json의 JSON 문법 오류, 입력 파싱 실패 → 가드 hook이 exit 1로 끝나고 Claude Code는 도구 실행을 계속한다 | 설정 문법 오류는 `verify --quick`과 CI가 바로 잡는다 |
| 이 하네스의 hook은 Claude Code 설정(.claude/settings.json)으로만 연결된다 | Codex 등 다른 에이전트에서는 Stop hook·편집·명령 가드가 돌지 않는다 | AGENTS.md(지시) + pre-commit(강제)까지만 공통이다 |

**정적 파서의 오탐·미탐.** 검사는 TypeScript 컴파일러가 아니라 정규식과 줄 단위 읽기로 동작한다(외부 패키지 없이 빈 프로젝트에서 돌기 위해서).

| 검사 | 놓치는 것(미탐) | 잘못 잡는 것(오탐) |
|---|---|---|
| route-guards · api-docs | 데코레이터를 변수·함수로 조합한 경우, 부모 클래스에서 상속한 데코레이터·라우트, 여러 줄에 걸친 문자열(템플릿 리터럴) 안의 괄호 | 클래스 데코레이터로 권한을 거는 커스텀 방식(이름을 `authDecorators`에 넣으면 해결) |
| import-boundaries | `tsconfig` paths를 `aliases`에 적지 않은 경우, 템플릿 리터럴 동적 import, 재수출(barrel)을 거친 간접 의존 | 문자열 안의 `/*`·`//`가 주석 제거를 건드리는 드문 경우 |
| doc-links · doc-paths | 참조형 링크(`[t][id]`), 백틱 밖에 쓴 경로, `pathPrefixes` 밖의 경로 | 펜스 안에 다른 종류의 펜스를 중첩한 문서 |
| comment-style | 패턴에 없는 표현 | 패턴과 우연히 같은 정상 주석(패턴을 좁힌다) |

이 한계 때문에 R-AUTH-01은 런타임 e2e 템플릿(harness/templates/roles-coverage.e2e-spec.ts)을 함께 쓰고, 검사는 결과 메모에 **실제로 본 파일·라우트 수**를 남긴다. 숫자가 예상과 다르면 파서를 의심한다(v0.5에서 이렇게 파서 버그를 찾았다).

**플랫폼.** Windows(PowerShell·Git Bash)와 Linux를 CI 매트릭스(.github/workflows/verify.yml)로 확인한다. 경로는 내부에서 `/`로 바꿔 비교하고, pre-commit은 .gitattributes로 LF를 강제한다. hook 명령의 `$CLAUDE_PROJECT_DIR`가 Windows 셸에서 펼쳐지지 않으면 README의 안내대로 상대 경로로 바꾼다. macOS는 CI에 넣지 않았다(Linux와 같은 POSIX 경로라 차이가 작다고 판단).

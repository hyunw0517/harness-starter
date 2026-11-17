# harness-starter — 하네스 엔지니어링 범용 템플릿

새 프로젝트에 복사해서 쓰는 **에이전트 작업 환경(하네스)** 템플릿. 앱 코드는 없다. 기본 가정은 NestJS + Next.js + Prisma이고, 다른 스택이면 harness/harness.config.json만 바꾸면 된다.

버전과 이력: [harness/CHANGELOG.md](harness/CHANGELOG.md) · 설계: [docs/harness.md](docs/harness.md)

## 핵심 아이디어

문서에만 있는 규칙은 에이전트가 잊으면 끝이다. 그래서 규칙마다 **무엇이 강제하는지**를 대장에 적고, 가능한 것은 검사·hook으로 옮긴다.

| 층 | 구성 |
|---|---|
| 지시 | AGENTS.md(목차 + `[R-XXX-00]` 태그 규칙), CLAUDE.md, docs/, skill(devlog, harness) |
| 강제 | 검사 6종(harness/checks), 편집·명령 가드 hook, pre-commit |
| 되먹임 | Stop hook(검증 실패 시 끝내지 못함), SessionStart hook(처리할 작업·최근 커밋 주입) |

## 새 프로젝트에 적용

```bash
# 1. 이 폴더를 새 프로젝트 이름으로 복사 (.git, .claude/harness-state.json 제외)
# 2. 새 폴더에서
node harness/install-claude.mjs     # hook·skill을 .claude/에 설치
git init
node harness/install-git-hooks.mjs  # pre-commit 연결
node harness/verify.mjs --quick     # 하네스 검사
npm run harness:test                # 하네스 자체 테스트
```

이후 할 일은 docs/plan.md "처리할 작업"에 있고, 세션을 시작하면 Claude가 그 목록을 보고 시작한다.

Node 22 이상, 외부 패키지 없음.

## 발전시키는 방법

프로젝트에서 하네스가 잘못 막거나 새 검사가 필요했던 일은 devlog에 **(하네스 개선)**으로 표시해 두고, 모아서 이 템플릿에 되돌린다(`/harness` skill의 "템플릿 반영"). 프로젝트 전용 설정은 harness/examples/에 예시로 남긴다. 절차는 [docs/harness.md](docs/harness.md) 8장.

## 알아 둘 것

- hook·skill의 원본은 harness/claude/에 있다. .claude 폴더는 설치본이므로, 고칠 때는 원본을 고치고 `node harness/install-claude.mjs --force`로 다시 설치한다.
- hook 명령은 `node "$CLAUDE_PROJECT_DIR/harness/hooks/..."` 형식이다. Windows에서 hook이 "파일을 찾을 수 없다"로 실패하면 harness/claude/settings.json의 명령을 `node harness/hooks/...`(상대 경로)로 바꾸고 다시 설치한다.
- 패키지 검증 스크립트(typecheck, lint:check, test) 이름과 예시는 [harness/templates/package-scripts.md](harness/templates/package-scripts.md).

@AGENTS.md

# Claude Code 전용

> 공통 규칙은 위의 AGENTS.md가 원본이다. 여기에는 Claude Code에만 해당하는 것만 둔다.

## Skill

| 작업 | skill |
|---|---|
| 세션 기록, 처리할 작업 갱신, 커밋 해시 채우기 | `/devlog` |
| 하네스 점검, 규칙 추가, 문서 정리 | `/harness` |

## Hook (원본 `harness/claude/settings.json`)

| 시점 | 하는 일 |
|---|---|
| 세션 시작 | 처리할 작업 · 마지막 devlog · 최근 커밋 · 하네스 상태를 맥락에 넣는다 |
| 파일 수정 전 | `.env`·lock·기존 마이그레이션 수정을 막는다 |
| 명령 실행 전 | DB 초기화·검증 우회·강제 푸시를 막고, 되돌리기 어려운 git 명령은 묻는다 |
| 응답 끝낼 때 | 바뀐 패키지의 typecheck·lint:check와 하네스 검사를 돌리고, 실패하면 끝내지 못하게 한다 |

hook·skill을 고칠 때는 `harness/claude/`를 고치고 사용자에게 `node harness/install-claude.mjs --force` 실행을 부탁한다(에이전트는 .claude 폴더에 직접 쓰지 않는다).

hook이 막으면 우회하지 말고 이유를 읽는다. 규칙이 틀렸다고 판단되면 사용자에게 규칙 변경을 제안한다.

# 개발 일정

> 일정과 진행 상황의 기준. "처리할 작업"은 세션 간 인수인계 목록이다 — SessionStart hook이 새 세션에 보여 주고, 세션을 끝낼 때 갱신한다 [R-PROC-03].

## 처리할 작업

- [ ] `node harness/install-claude.mjs` 실행 (hook·skill 설치, 처음 한 번)
- [ ] 프로젝트 목적·스택을 AGENTS.md 1장에 채우기
- [ ] backend/·frontend/ 생성 → 각 package.json에 typecheck·lint:check 추가 (harness/templates/package-scripts.md)
- [ ] git init → `node harness/install-git-hooks.mjs`
- [ ] 모듈 구조가 정해지면 harness.config.json `boundaries` 선언 (harness/examples/ 참고)
- [ ] 인증을 만들면 roles-coverage e2e 템플릿을 backend/test/로 복사

## 일정

| 기간 | 목표 |
|---|---|
| (작성 예정) | |

## 변경 이력

| 날짜 | 내용 |
|---|---|
| (시작일) | 하네스 템플릿에서 시작 |

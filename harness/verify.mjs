#!/usr/bin/env node
// 하네스 검증 진입점. 사람·에이전트·hook·pre-commit이 모두 이 한 명령을 쓴다.
//
//   node harness/verify.mjs                 하네스 검사 + 각 패키지 스크립트(typecheck, lint:check, test)
//   node harness/verify.mjs --quick         하네스 검사만 (1초 안쪽, SessionStart·pre-commit용)
//   node harness/verify.mjs --changed       git으로 바뀐 파일이 있는 패키지만 스크립트 실행
//   node harness/verify.mjs --stop          --changed + stopHook.scripts 설정대로 (Stop hook·pre-commit용)
//   node harness/verify.mjs --scripts=typecheck,lint:check   실행할 패키지 스크립트 지정
//   node harness/verify.mjs --only=route-guards              특정 검사만
//   node harness/verify.mjs --json          결과를 JSON으로
//
// 종료 코드: 0 통과 / 1 실패
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_ROOT, isMain, loadConfig, loadRules, readJson, toPosix } from './lib/util.mjs';
import agentsSize from './checks/agents-size.mjs';
import docLinks from './checks/doc-links.mjs';
import docPaths from './checks/doc-paths.mjs';
import rulesRegistry from './checks/rules-registry.mjs';
import importBoundaries from './checks/import-boundaries.mjs';
import routeGuards from './checks/route-guards.mjs';
import apiDocs from './checks/api-docs.mjs';
import commentStyle from './checks/comment-style.mjs';

export const CHECKS = [agentsSize, docLinks, docPaths, rulesRegistry, importBoundaries, routeGuards, apiDocs, commentStyle];

export function parseArgs(argv) {
  const opts = { quick: false, changed: false, stop: false, json: false, only: null, scripts: null };
  for (const a of argv) {
    if (a === '--quick') opts.quick = true;
    else if (a === '--changed') opts.changed = true;
    else if (a === '--stop') opts.stop = opts.changed = true;
    else if (a === '--json') opts.json = true;
    else if (a.startsWith('--only=')) opts.only = a.slice(7).split(',');
    else if (a.startsWith('--scripts=')) opts.scripts = a.slice(10).split(',').filter(Boolean);
  }
  return opts;
}

/**
 * `git status --porcelain -z` 출력 → 바뀐 파일 경로 목록.
 * -z를 쓰는 이유: 기본 출력은 한글 등 비ASCII 이름을 "\354\204\244" 같은 8진 이스케이프로 감싸서,
 * 그대로 쓰면 실제 파일을 찾지 못한다(Stop hook 지문이 파일 수정을 못 알아챔).
 * 이름 바꾸기·복사(R/C)는 "새 경로\0옛 경로" 두 항목이므로 옛 경로를 건너뛴다.
 */
export function parsePorcelainZ(stdout) {
  const parts = stdout.split('\0');
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    files.push(entry.slice(3));
    if (entry[0] === 'R' || entry[0] === 'C') i++;
  }
  return files;
}

/** git이 있으면 바뀐(추적·미추적) 파일 목록, 아니면 null */
export function changedFiles(root) {
  const r = spawnSync('git', ['status', '--porcelain', '-z', '-uall'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) return null;
  return parsePorcelainZ(r.stdout);
}

export function runChecks(root, config, only) {
  const rules = loadRules(root);
  const ctx = { root, config, rules, checkIds: CHECKS.map((c) => c.id) };
  // 오타 난 검사 id는 "아무것도 검사하지 않고 통과"가 되므로 오류로 알린다
  const unknown = (only ?? []).filter((id) => !ctx.checkIds.includes(id));
  if (unknown.length) {
    return [{ id: 'verify', title: '--only 옵션', errors: [`없는 검사 id: ${unknown.join(', ')} (있는 것: ${ctx.checkIds.join(', ')})`], warnings: [], notes: [] }];
  }
  return CHECKS.filter((c) => !only || only.includes(c.id)).map((c) => {
    try {
      return { id: c.id, title: c.title, ...c.run(ctx) };
    } catch (e) {
      return { id: c.id, title: c.title, errors: [`검사 자체가 실패했다: ${e.message}`], warnings: [], notes: [] };
    }
  });
}

function runPackageScripts(root, config, opts) {
  const results = [];
  // stopHook.scripts는 배열(모든 패키지 공통) 또는 { 패키지: [스크립트] } — 기존 lint 오류가 남은 패키지만 typecheck로 낮출 때 쓴다
  const stopScripts = config.stopHook?.scripts ?? ['typecheck'];
  const scriptsFor = (pkg) =>
    opts.scripts ?? (opts.stop ? (Array.isArray(stopScripts) ? stopScripts : stopScripts[pkg] ?? []) : config.packageScripts ?? ['typecheck', 'lint:check', 'test']);
  const changed = opts.changed ? changedFiles(root) : null;
  for (const pkg of config.packages ?? []) {
    const pkgJson = path.join(root, pkg, 'package.json');
    if (!fs.existsSync(pkgJson)) continue;
    if (changed && !changed.some((f) => toPosix(f).startsWith(pkg + '/'))) continue;
    const defined = readJson(pkgJson).scripts ?? {};
    for (const s of scriptsFor(pkg)) {
      if (!defined[s]) {
        results.push({ id: `${pkg}:${s}`, skipped: true, errors: [], warnings: [`${pkg}/package.json에 "${s}" 스크립트가 없다 — harness/templates/package-scripts.md 참고`], notes: [] });
        continue;
      }
      if (!fs.existsSync(path.join(root, pkg, 'node_modules'))) {
        results.push({ id: `${pkg}:${s}`, skipped: true, errors: [], warnings: [`${pkg}/node_modules가 없다 — npm install 후 다시 실행`], notes: [] });
        continue;
      }
      const started = Date.now();
      // Windows에서 npm은 npm.cmd라 셸을 거쳐야 한다. 인자 배열 + shell은 Node 24+에서 DEP0190 경고가 나므로 한 문자열로 넘긴다
      // (스크립트 이름은 사용자 입력이 아니라 harness.config.json과 package.json에서 온다)
      const r = spawnSync(`npm run ${s} --silent`, { cwd: path.join(root, pkg), encoding: 'utf8', shell: true });
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-30).join('\n');
      results.push({
        id: `${pkg}:${s}`,
        errors: r.status === 0 ? [] : [`npm run ${s} 실패 (${secs}s)\n${tail}`],
        warnings: [],
        notes: r.status === 0 ? [`통과 (${secs}s)`] : [],
      });
    }
  }
  return results;
}

export function verify(root = DEFAULT_ROOT, argv = []) {
  const opts = parseArgs(argv);
  const config = loadConfig(root);
  const results = runChecks(root, config, opts.only);
  if (!opts.quick && !opts.only) results.push(...runPackageScripts(root, config, opts));
  const errors = results.reduce((n, r) => n + r.errors.length, 0);
  const warnings = results.reduce((n, r) => n + r.warnings.length, 0);
  return { ok: errors === 0, errors, warnings, results };
}

export function format(report) {
  const lines = [];
  for (const r of report.results) {
    const mark = r.errors.length ? '✗' : r.skipped ? '–' : '✓';
    lines.push(`${mark} ${r.title ?? r.id}${r.notes?.length ? ' — ' + r.notes.join(', ') : ''}`);
    for (const e of r.errors) lines.push(`    오류  ${e.replace(/\n/g, '\n          ')}`);
    for (const w of r.warnings) lines.push(`    경고  ${w}`);
  }
  lines.push('');
  lines.push(report.ok ? `통과 (경고 ${report.warnings}개)` : `실패: 오류 ${report.errors}개, 경고 ${report.warnings}개`);
  return lines.join('\n');
}

if (isMain(import.meta.url)) {
  const argv = process.argv.slice(2);
  const report = verify(DEFAULT_ROOT, argv);
  console.log(parseArgs(argv).json ? JSON.stringify(report, null, 2) : format(report));
  process.exit(report.ok ? 0 : 1);
}

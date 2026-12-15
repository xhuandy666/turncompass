import { query, scrub } from './codex.mjs';
import { basename } from 'node:path';

const health = {
  userPromptSubmit: 'UserPromptSubmit',
  stop: 'Stop',
  interrupt: 'Interrupt',
};

export function hookHealth(rows = []) {
  const ours = rows.filter(h => h.pluginId === 'turncompass@turncompass-plugins');
  const pending = [], missing = [], duplicate = [];
  for (const [key, name] of Object.entries(health)) {
    const hooks = ours.filter(h => h.eventName === key);
    if (hooks.length > 1) duplicate.push(name);
    else if (!hooks.length || !hooks[0].enabled) missing.push(name);
    else if (hooks[0].trustStatus !== 'trusted') pending.push(name);
  }
  const ready = pending.length + missing.length + duplicate.length === 0;
  return { ready, pending, missing, duplicate };
}

export async function readiness() {
  // No thread/start. Loading the catalog alone cannot start another review.
  const [response] = await query([['hooks/list', {}]], undefined,
    { inspectHooks: true, timeout: 12000 });
  return hookHealth(response?.data?.[0]?.hooks);
}

function label(command) {
  // Emit fixed labels only. Shell text, arguments, URLs and output can contain
  // credentials or user-controlled instructions.
  if (/\b(?:vitest|jest|pytest|xcodebuild test|go test|cargo test|node --test|(?:npm|yarn|pnpm|bun)(?: run)? test)\b/i.test(command))
    return '测试相关命令';
  if (/\b(?:tsc|eslint|prettier|ruff|clippy|lint|typecheck)\b/i.test(command)) return '静态检查相关命令';
  if (/\b(?:build|xcodebuild|make|cmake)\b/i.test(command)) return '构建相关命令';
  return '本地命令';
}
export function summarizeTurn(turn, turnId) {
  if (!turn || turn.id !== turnId || !Array.isArray(turn.items)) return [];
  const rows = [];
  for (const item of turn.items) {
    if (item.type === 'commandExecution') {
      const code = Number.isInteger(item.exitCode) ? item.exitCode : null;
      rows.push(label(item.command || '') + (code === null ? ' · 未取得退出码' : ' · 退出码 ' + code));
    } else if (item.type === 'fileChange' && Array.isArray(item.changes)) {
      const names = item.changes.slice(0, 4).map(c => {
        const name = basename(String(c.path || ''));
        if (/^\.env|\.(?:p12|key|pem|pfx)$|credential|secret|password/iu.test(name)) return '[名称隐藏]';
        return scrub(name).replace(/[^\p{Letter}\p{Number}._-]/gu, '').slice(0, 55);
      });
      rows.push('文件变更 ' + (item.status === 'completed' ? '已执行' : '未确认') +
        ' · ' + item.changes.length + ' 项 ' + names.join('、'));
    }
  }
  // Preserve the most recent explicit check of each kind even after many
  // unrelated commands have displaced it from the tail.
  const tail = rows.slice(-18);
  const checks = ['测试相关命令', '构建相关命令', '静态检查相关命令']
    .filter(k => !tail.some(x => x.startsWith(k)))
    .map(k => rows.findLast(x => x.startsWith(k))).filter(Boolean);
  return [...checks, ...tail];
}
export async function observe(tid, turnId, signal) {
  const [res] = await query([['thread/turns/list', {
    threadId: tid, itemsView: 'full', sortDirection: 'desc', limit: 1,
  }]], undefined, { signal, timeout: 6500 });
  return summarizeTurn(res?.data?.[0], turnId);
}

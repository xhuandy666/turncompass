import { query, scrub, uuid } from './codex.mjs';
import { readTurns } from './conversation.mjs';
import { basename } from 'node:path';

const health = {
  userPromptSubmit: 'UserPromptSubmit',
  stop: 'Stop',
  interrupt: 'Interrupt',
};

export function hookHealth(rows = []) {
  const ours = rows.filter((h) => h.pluginId === 'turncompass@turncompass-plugins');
  const pending = [],
    missing = [],
    duplicate = [];
  for (const [key, name] of Object.entries(health)) {
    const hooks = ours.filter((h) => h.eventName === key);
    if (hooks.length > 1) duplicate.push(name);
    else if (!hooks.length || !hooks[0].enabled) missing.push(name);
    else if (hooks[0].trustStatus !== 'trusted') pending.push(name);
  }
  const ready = pending.length + missing.length + duplicate.length === 0;
  return { ready, pending, missing, duplicate };
}

export async function readiness() {
  // No thread/start. Loading the catalog alone cannot start another review.
  const [response] = await query([['hooks/list', {}]], undefined, { inspectHooks: true, timeout: 12000 });
  return hookHealth(response?.data?.[0]?.hooks);
}

function label(command) {
  // Emit fixed labels only. Shell text, arguments, URLs and output can contain
  // credentials or user-controlled instructions.
  if (
    /\b(?:vitest|jest|pytest|xcodebuild test|go test|cargo test|node --test|(?:npm|yarn|pnpm|bun)(?: run)? test)\b/i.test(
      command,
    )
  )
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
    } else if (item.type === 'mcpToolCall') {
      // A completed call does not establish the state of a remote service.
      // Never forward arguments, result bodies, URLs or server-specific identifiers.
      const ok = item.status === 'completed' && !item.error && !item.result?.isError;
      rows.push(ok ? '应用工具调用完成 · 结果内容未提供' : '应用工具调用未确认成功');
    } else if (item.type === 'fileChange' && Array.isArray(item.changes)) {
      const names = item.changes.slice(0, 4).map((c) => {
        const name = basename(String(c.path || ''));
        if (/^\.env|\.(?:p12|key|pem|pfx)$|credential|secret|password/iu.test(name)) return '[名称隐藏]';
        return scrub(name)
          .replace(/[^\p{Letter}\p{Number}._-]/gu, '')
          .slice(0, 55);
      });
      rows.push(
        '文件变更 ' +
          (item.status === 'completed' ? '已执行' : '未确认') +
          ' · ' +
          item.changes.length +
          ' 项 ' +
          names.join('、'),
      );
    }
  }
  // Preserve the most recent explicit check of each kind even after many
  // unrelated commands have displaced it from the tail.
  const tail = rows.slice(-18);
  const checks = ['测试相关命令', '构建相关命令', '静态检查相关命令']
    .filter((k) => !tail.some((x) => x.startsWith(k)))
    .map((k) => rows.findLast((x) => x.startsWith(k)))
    .filter(Boolean);
  return [...checks, ...tail];
}
export async function observe(tid, turnId, signal) {
  const [res] = await query(
    [
      [
        'thread/turns/list',
        {
          threadId: tid,
          itemsView: 'full',
          sortDirection: 'desc',
          limit: 1,
        },
      ],
    ],
    undefined,
    { signal, timeout: 6500 },
  );
  return summarizeTurn(res?.data?.[0], turnId);
}

// Read the bound thread only. In a second App Server, an in-flight turn
// frequently appears as interrupted with no completion timestamp.
export function describeTurn(turn) {
  if (!uuid(turn?.id)) return null;
  const items = turn.items || [];
  const requests = items.filter((i) => i.type === 'userMessage');
  const lines = readTurns([{ items: requests }], scrub).turns;
  const goal = (lines[0] || '').replace(/^【第 \d+ 轮】\n用户　/, '').trim();
  const final = items.findLast(
    (i) => i.type === 'agentMessage' && (!i.phase || i.phase === 'final_answer') && i.text?.trim(),
  );
  const progress = items.findLast(
    (i) => i.type === 'agentMessage' && i.phase === 'commentary' && i.text?.trim(),
  );
  const done = turn.status === 'completed';
  const ended = !done && (turn.completedAt != null || turn.status === 'failed');
  return {
    id: turn.id,
    goal,
    startedAt: turn.startedAt,
    answer: scrub(final?.text).trim(),
    progress: scrub(progress?.text).trim().slice(-3000),
    status: done ? 'completed' : ended ? 'interrupted' : 'running',
  };
}
export async function latest(tid, { progress = false } = {}) {
  if (!uuid(tid)) throw Error('请先绑定本地会话。');
  try {
    const [result] = await query(
      [
        [
          'thread/turns/list',
          {
            // Summary excludes the model's visible in-progress commentary. Fetch
            // those events only for an armed semi-automatic task before its preview.
            threadId: tid,
            itemsView: progress ? 'full' : 'summary',
            limit: 1,
            sortDirection: 'desc',
          },
        ],
      ],
      undefined,
      { timeout: 6500 },
    );
    return describeTurn(result.data?.[0]);
  } catch (e) {
    if (e.code === 'THREAD_NOT_READY') return null;
    throw e;
  }
}

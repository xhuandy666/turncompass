// The sidebar and each short-lived hook are separate processes. Only hold a
// per-thread lock for the local read/modify/rename, never for a model request.
import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

export const dataDir = join(homedir(), 'Library', 'Application Support', 'TurnCompass');
export const digest = (text) => createHash('sha256').update(text).digest('hex');
export const active = (s) =>
  ['waiting', 'running', 'reviewing', 'continuing', 'ready', 'suggested'].includes(s?.status);
export const suspended = (s) => ['attention', 'paused'].includes(s?.status);
export const ongoing = (s) => active(s) || suspended(s);
export const retention = 24 * 3600_000;

// A decision is a checkpoint. Keep the objective and acceptance criteria
// available across MCP restarts and user turns, until explicitly finished.
export function pause(s, status, message, now) {
  s.status = status;
  s.message = message;
  s.pausedAt = now;
  delete s.reviewId;
  delete s.reviewUntil;
  delete s.delivery;
  delete s.expected;
  delete s.liveId;
  delete s.provisional;
  return s;
}

export function finish(s, status, message, now) {
  pause(s, status, message, now);
  delete s.pausedAt;
  s.finishedAt = now;
  for (const k of [
    'goal',
    'objective',
    'lastAnswer',
    'criteria',
    'instructions',
    'lastDraft',
    'turn',
    'decision',
  ])
    delete s[k];
  return s;
}

export function expire(s, now) {
  if (!active(s)) return s;
  if (s.deadline && now >= s.deadline)
    return pause(s, 'paused', '已到设定的跟进时长。可以调整设置后从这里继续。', s.deadline);
  if (s.status === 'reviewing' && now >= s.reviewUntil)
    return pause(s, 'paused', '本次复核超时，任务已保留。', s.reviewUntil);
  return s;
}

export class PilotStore {
  constructor(root = dataDir, now = Date.now) {
    this.dir = join(root, 'supervision');
    this.now = now;
  }
  path(tid) {
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(tid || ''))
      throw Error('自动监督仅适用于已绑定的本地会话。');
    return join(this.dir, digest('pilot:' + tid) + '.json');
  }
  load(file) {
    try {
      const s = JSON.parse(readFileSync(file, 'utf8'));
      if (!s?.id || ![1, 2].includes(s.format) || !Array.isArray(s.rounds)) throw Error();
      const now = this.now();
      if (s.format === 1) {
        if (now - s.createdAt >= retention) return null;
        // A one-shot suggestion from an older release never grants ongoing access.
        if (s.status === 'suggested' || (s.mode === 'suggest' && active(s)))
          pause(s, 'paused', '旧版的一次性建议已保留。请确认后再跟进。', s.finishedAt || s.createdAt);
        s.format = 2;
      }
      expire(s, now);
      if (
        !active(s) &&
        s.status !== 'attention' &&
        now - (s.finishedAt || s.pausedAt || s.createdAt) >= retention
      )
        return null;
      return s;
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw Error('本地监督记录损坏，已停止接续。请清除记录后重试。');
    }
  }
  read(tid) {
    return this.load(this.path(tid));
  }
  async edit(tid, update, create = false) {
    const file = this.path(tid);
    if (!create && !existsSync(file)) return null;
    if (create) mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const lock = file + '.lock';
    for (let attempt = 0; ; attempt++) {
      try {
        mkdirSync(lock, { mode: 0o700 });
        break;
      } catch (e) {
        if (e.code !== 'EEXIST' || attempt >= 60) throw Error('监督状态忙，请重试。');
        // A terminated process can leave an empty lock. No lock holder waits on I/O
        // outside of the short local synchronous transaction below.
        try {
          if (Date.now() - statSync(lock).mtimeMs > 60_000) rmdirSync(lock);
        } catch {}
        await delay(10);
      }
    }
    try {
      const current = this.load(file);
      const next = update(current);
      if (next === undefined) return current;
      if (next === null) {
        try {
          unlinkSync(file);
        } catch (e) {
          if (e.code !== 'ENOENT') throw e;
        }
      } else {
        const temp = file + '.' + randomUUID();
        try {
          writeFileSync(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600 });
          renameSync(temp, file);
        } finally {
          try {
            unlinkSync(temp);
          } catch {}
        }
      }
      return next;
    } finally {
      rmdirSync(lock);
    }
  }
  sweep() {
    // No background job. Only touch old files belonging to this version.
    try {
      for (const name of readdirSync(this.dir)) {
        if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
        const path = join(this.dir, name);
        const lock = path + '.lock';
        try {
          if (this.now() - statSync(path).mtimeMs < retention) continue;
          mkdirSync(lock, { mode: 0o700 });
          try {
            if (this.now() - statSync(path).mtimeMs >= retention && !this.load(path)) unlinkSync(path);
          } finally {
            rmdirSync(lock);
          }
        } catch {}
      }
    } catch {}
  }
}

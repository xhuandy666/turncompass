import { Sessions } from './snapshots.mjs';
import { Pilot, pilotReads, pilotWrites, view as pilotView } from './pilot.mjs';
import { dataDir as root } from './pilot-store.mjs';
import { budget } from './pilot-state.mjs';
// Shared by the desktop client and the thread entrypoint. Only the host may set the
// binding. Conversation texts do not travel to the model until start().
import { boundProject } from './project.mjs';
import { randomUUID, createHash } from 'node:crypto';
import { join } from 'node:path';
import { mkdirSync, writeFileSync, existsSync, readFileSync, renameSync } from 'node:fs';
import { list, thread, models, prepare, scrub, runAnalysis, uuid, prefs, effortNames } from './codex.mjs';
const digest = (s) => createHash('sha256').update(s).digest('hex');
const defaults = {
  save: false,
  auto: false,
  model: 'gpt-6.3-astra',
  level: 'medium',
  preference: '平衡',
  followMinutes: 0,
  followLimit: 0,
};
function read(f, fallback) {
  if (!existsSync(f)) return fallback;
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    throw new Error('无法读取已保存的记录，已保留原文件。');
  }
}
function write(f, obj) {
  const temp = f + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify(obj), { mode: 0o600, flag: 'wx' });
  renameSync(temp, f);
}
export const commands = [
  ...pilotReads,
  ...pilotWrites,
  'init',
  'models',
  'current',
  'preview',
  'revise',
  'project',
  'list',
  'select',
  'clean',
  'start',
  'poll',
  'cancel',
  'history',
  'restore',
  'edit',
  'clear',
  'preferences',
];
const idsafe = (s) => typeof s === 'string' && s.length <= 96;
export class Service {
  constructor({
    desktop = false,
    dataRoot = root,
    runner = runAnalysis,
    source = thread,
    enumerate = list,
    catalog = models,
    pilot = new Pilot({ root: dataRoot, catalog }),
  } = {}) {
    this.pilot = pilot;
    this.desktop = desktop;
    this.dataRoot = dataRoot;
    this.dir = join(dataRoot, 'settings-and-history');
    this.runner = runner;
    this.source = source;
    this.enumerate = enumerate;
    this.catalog = catalog;
    this.snaps = new Sessions();
    this.jobs = new Map();
    this.choices = new Map();
    this.settingsFile = join(this.dir, 'settings.json');
    this.anonymous = 'anon-' + randomUUID();
  }
  identity(meta) {
    if (this.desktop) return { tid: '', key: 'desktop' };
    const tid = uuid(meta?.threadId) ? meta.threadId : '';
    // Per-invocation metadata, never process.env, latest thread or the user-provided goal.
    const channel = tid
      ? 'thread:' + tid
      : meta?.['openai/session']
        ? 'session:' + meta['openai/session']
        : this.anonymous;
    return { tid, key: digest(channel) };
  }
  settings() {
    const settings = { ...defaults, ...read(this.settingsFile, {}) };
    delete settings.limit;
    return settings;
  }
  setPrefs(o) {
    const v = this.settings();
    if (o.followMinutes !== undefined || o.followLimit !== undefined) {
      const b = budget(o.followMinutes ?? v.followMinutes, o.followLimit ?? v.followLimit);
      v.followMinutes = b.minutes;
      v.followLimit = b.limit;
    }
    if (typeof o.save === 'boolean') v.save = o.save;
    if (typeof o.auto === 'boolean') v.auto = o.auto;

    if (prefs.includes(o.preference)) v.preference = o.preference;
    if (/^gpt-[a-z0-9.-]+$/.test(o.model) && Object.hasOwn(effortNames, o.level)) {
      v.model = o.model;
      v.level = o.level;
    }
    mkdirSync(this.dir, { mode: 0o700, recursive: true });
    write(this.settingsFile, v);
    return v;
  }
  file(key) {
    return join(this.dir, key + '.json');
  }
  history(key) {
    return read(this.file(key), []);
  }
  update(key, arr) {
    while (arr.length > 80) {
      const i = arr.findLastIndex((r, j) => !r.favorite && j > 0);
      if (i < 0) throw new Error('收藏已满，请先清理旧记录。');
      arr.splice(i, 1);
    }
    mkdirSync(this.dir, { mode: 0o700, recursive: true });
    write(this.file(key), arr);
  }
  lookup(key, id) {
    return this.history(key).find((v) => v.id === id);
  }
  summary(key) {
    return this.history(key).map((r) => ({
      id: r.id,
      title: r.result.title || r.goal?.slice(0, 40),
      favorite: !!r.favorite,
      time: r.time,
      model: r.result.model,
      effort: r.result.effort,
      legacy: !!r.legacy,
    }));
  }
  find(key, id) {
    const job = this.jobs.get(id);
    if (!job || job.key !== key) throw new Error('找不到该会话的分析。请查看历史或重新分析。');
    return job;
  }
  view(job) {
    const { id, status, message, record, started, model, level, warning, progress } = job;
    return { id, status, message, record, started, model, level, warning, progress };
  }
  async start(key, x) {
    const snapshot = x.snapshot ? this.snaps.get(key, x.snapshot) : null;
    if (!snapshot && x.context && x.context.length > 32000) throw Error('请通过会话入口导入长对话。');
    const fields = prepare({ ...x, context: snapshot ? snapshot.pages.join('') : x.context }),
      { model, level } = x;
    const { context, ...publicInput } = fields;
    // Keep blank goals blank in saved forms. The next run should use the
    // materials that are actually selected then, not an old fallback prompt.
    if (!String(x.goal ?? '').trim()) publicInput.goal = '';
    if (snapshot) publicInput.conversation = snapshot.meta;
    const catalog = await this.catalog();
    if (!catalog.some((m) => m.id === model && m.levels.includes(level)))
      throw new Error('所选模型不支持此档位。');
    if ([...this.jobs.values()].some((j) => j.key === key && j.status === 'running'))
      throw new Error('这条会话有分析正在运行。');
    for (const [id, j] of this.jobs) if (j.key === key && j.status !== 'running') this.jobs.delete(id);
    const id = randomUUID(),
      control = new AbortController(),
      started = Date.now();
    const job = { id, key, control, status: 'running', started, model, level, input: publicInput };
    this.jobs.set(id, job);
    const save = this.settings().save;
    Promise.resolve()
      .then(() =>
        this.runner({ ...fields, model, level }, control.signal, (p) => {
          job.progress = p;
        }),
      )
      .then((result) => {
        if (control.signal.aborted) return;
        job.status = 'done';
        const row = { id, time: Date.now(), favorite: false, input: publicInput, result, model, level };
        job.record = row;
        if (save && this.settings().save) {
          try {
            this.update(key, [row, ...this.history(key)]);
          } catch {
            job.warning = '分析已完成，但写入历史失败，请先复制结果。';
          }
        }
      })
      .catch((e) => {
        if (job.status === 'running') {
          job.status = 'failed';
          job.message = e.message || '分析失败。';
        }
      })
      .finally(() => {
        setTimeout(
          () => {
            this.jobs.delete(id);
          },
          15 * 60 * 1000,
        ).unref();
      });
    return this.view(job);
  }
  async handle(meta, op, data = {}) {
    const { tid, key } = this.identity(meta);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('参数格式不正确。');
    if (pilotReads.includes(op) || pilotWrites.includes(op)) return this.pilot.command(tid, op, data);
    switch (op) {
      case 'init': {
        const settings = this.settings();
        const job = [...this.jobs.values()].find((j) => j.key === key && j.status === 'running');
        return {
          threadId: tid,
          pilot: tid ? pilotView(this.pilot.store.read(tid)) : null,
          settings,
          job: job ? { ...this.view(job), input: job.input } : null,
          levels: effortNames,
        };
      }
      case 'models':
        return { models: await this.catalog() };
      case 'clean':
        return { goal: scrub(data.goal).trim(), supplement: scrub(data.supplement).trim() };
      case 'current': {
        if (!tid) throw new Error('客户端未提供当前会话编号。请手动选取或粘贴。');
        try {
          return this.snaps.put(key, await this.source(tid));
        } catch (e) {
          // The sidebar can open before the host has persisted its first turn.
          // Never invent a snapshot, or substitute another thread, while waiting.
          if (e.code === 'THREAD_NOT_READY') return { id: tid, waiting: true };
          throw e;
        }
      }
      case 'preview':
        return this.snaps.page(key, data.snapshot, data.index);
      case 'revise':
        return this.snaps.edit(key, data.snapshot, data.index, data.text);
      case 'project':
        return boundProject(tid);
      case 'list': {
        const rows = await this.enumerate(
          typeof data.cursor === 'string' ? data.cursor.slice(0, 1024) : '',
        );
        const allowed = this.choices.get(key) || new Set();
        for (const row of rows.items) allowed.add(row.id);
        this.choices.set(key, allowed);
        return rows;
      }
      case 'select': {
        if (!this.choices.get(key)?.has(data.id)) throw new Error('请先打开列表并选择对应的会话。');
        return this.snaps.put(key, await this.source(data.id));
      }
      case 'start':
        return this.start(key, data);
      case 'poll':
        return this.view(this.find(key, data.id));
      case 'cancel': {
        const j = this.find(key, data.id);
        if (j.status === 'running') {
          j.status = 'cancelled';
          j.message = '已停止分析。';
          j.control.abort();
        }
        return this.view(j);
      }
      case 'history':
        return { items: this.summary(key) };
      case 'restore': {
        const r = this.lookup(key, data.id);
        if (!r) throw new Error('这条记录已删除。');
        if (r.input?.conversation) {
          try {
            this.snaps.get(key, r.input.conversation.snapshot);
          } catch {
            return { ...r, expired: true };
          }
        }
        return r;
      }
      case 'edit': {
        if (!idsafe(data.id)) throw new Error('无效编号。');
        const arr = this.history(key);
        let r = arr.find((row) => row.id === data.id);
        if (data.remove === true) {
          this.update(
            key,
            arr.filter((row) => row.id !== data.id),
          );
          if (this.jobs.get(data.id)?.key === key) this.jobs.delete(data.id);
          return { removed: true };
        }
        if (!r) {
          r = this.find(key, data.id).record;
          if (!r) throw new Error('没有可保存的结果。');
          arr.unshift(r);
        }
        if (typeof data.favorite === 'boolean') r.favorite = data.favorite;
        if (typeof data.edited === 'string') r.edited = scrub(data.edited).slice(0, 32000);
        this.update(key, arr);
        return { favorite: r.favorite };
      }
      case 'clear':
        this.update(key, []);
        for (const [id, j] of this.jobs)
          if (j.key === key && j.status !== 'running') this.jobs.delete(id);
        return { ok: true };
      case 'preferences':
        if (data.taskId && tid && data.followMinutes !== undefined && data.followLimit !== undefined)
          await this.pilot.configure(tid, data.taskId, budget(data.followMinutes, data.followLimit));
        return this.setPrefs(data);
      default:
        throw new Error('不支持的操作。');
    }
  }
  dispose() {
    for (const j of this.jobs.values()) j.control.abort();
  }
}

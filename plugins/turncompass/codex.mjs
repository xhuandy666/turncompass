import { historyPages, analyzeAll } from './conversation.mjs';
// Only supported CLI/JSON-RPC calls. No shell interpolation or session log parsing.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
const dir = import.meta.dirname,
  home = homedir();
const cli =
  ['/Applications/ChatGPT.app', '/Applications/Codex.app', join(home, 'Applications/ChatGPT.app')]
    .flatMap((base) => [
      base + '/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex',
      base + '/Contents/Resources/codex',
    ])
    .concat(['/opt/homebrew/bin/codex', '/usr/local/bin/codex', join(home, '.local/bin/codex')])
    .find((p) => existsSync(p)) || 'codex';
const env = {
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin',
  LANG: 'en_US.UTF-8',
};
for (const key of [
  'HOME',
  'USER',
  'LOGNAME',
  'TMPDIR',
  'https_proxy',
  'http_proxy',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'ALL_PROXY',
  'CODEX_HOME',
  'SSL_CERT_FILE',
  'NODE_EXTRA_CA_CERTS',
])
  if (process.env[key]) env[key] = process.env[key];
const disabled = ['--disable', 'apps', '--disable', 'hooks', '--disable', 'plugins'];
const children = new Set();
function launch(args, cwd) {
  const p = spawn(cli, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true });
  children.add(p);
  p.once('close', () => children.delete(p));
  p.stdin.on('error', () => {});
  return p;
}
export function stop(p) {
  if (!p?.pid || !children.has(p)) return;
  const kill = (sig) => {
    if (children.has(p)) {
      try {
        process.kill(-p.pid, sig);
      } catch {
        try {
          p.kill(sig);
        } catch {}
      }
    }
  };
  kill('SIGTERM');
  setTimeout(() => kill('SIGKILL'), 1200).unref();
}
export function shutdown() {
  for (const p of children) stop(p);
}
export const uuid = (s) =>
  typeof s === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
export function scrub(s) {
  return String(s ?? '')
    .replaceAll(home + '/', '~/')
    .replace(
      /-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/gi,
      '[密钥已隐藏]',
    )
    .replace(/(?:Authorization\s*:\s*Bearer|Bearer)\s+[\w.\-+/=]+/gi, '[认证已隐藏]')
    .replace(
      /((?:api[ _-]?key|client[_ -]?secret|access[_-]?token|auth[_-]?token|密码|密钥|口令|authorization|password|cookie|token)["']?\s*[:：=]\s*)[^\n,，;；]+/gi,
      '$1[已隐藏]',
    )
    .replace(/(?:sk-|gh[pousr]_|github_pat_|glpat-|xox[baprs]-)[a-z\d_\-]{8,}/gi, '[密钥已隐藏]')
    .replace(/https?:\/\/[^/\s]+:[^/\s]+@[^\s]+/gi, '[链接已隐藏]')
    .replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, '[手机号已隐藏]');
}
function temp() {
  return mkdtempSync(join(tmpdir(), 'turncompass-'));
}
export function query(requests, onResult, { inspectHooks = false, timeout = 24000, signal } = {}) {
  if (signal?.aborted) return Promise.reject(Error('已取消。'));
  return new Promise((resolve, reject) => {
    const cwd = temp(),
      p = launch(['--no-daemon', 'app-server', '--stdio', ...(inspectHooks ? [] : disabled)], cwd);
    const lines = createInterface({ input: p.stdout });
    p.stderr.resume();
    let timer;
    function arm() {
      clearTimeout(timer);
      timer = setTimeout(() => end(new Error('Codex 查询超时，请重试。')), timeout);
    }
    arm();
    let ended = false;
    const abort = () => end(new Error('已取消。'));
    signal?.addEventListener('abort', abort, { once: true });
    const results = [];
    const send = (method, params, id) => p.stdin.write(JSON.stringify({ method, params, id }) + '\n');
    function end(error) {
      if (ended) return;
      ended = true;
      signal?.removeEventListener('abort', abort);
      clearTimeout(timer);
      lines.close();
      p.stdin.end();
      stop(p);
      if (error) reject(error);
      else resolve(results);
    }
    p.once('error', () => end(new Error('找不到 Codex CLI，请检查桌面版安装。')));
    p.once('close', () => {
      end(new Error('Codex 查询退出，请重试。'));
      rmSync(cwd, { force: true, recursive: true });
    });
    lines.on('line', (line) => {
      if (ended) return;
      let m;
      try {
        m = JSON.parse(line);
      } catch {
        return;
      }
      if (!Number.isInteger(m.id) || m.method) return;
      if (m.error) {
        const notReady = /not materialized|before first user message|thread not loaded/i.test(m.error.message);
        const error = new Error(
          notReady ? '当前会话暂时没有可读取的消息。' : '暂时无法读取该条记录。可改用手动选择或粘贴。',
        );
        if (notReady) error.code = 'THREAD_NOT_READY';
        return end(error);
      }
      if (m.id === 1) send('initialized', {});
      else {
        try {
          results[m.id - 2] = onResult ? onResult(m.result, m.id - 2, requests) : m.result;
        } catch (e) {
          return end(e);
        }
      }
      arm();
      if (m.id === requests.length + 1) return end();
      const [method, params] = requests[m.id - 1];
      send(method, params, m.id + 1);
    });
    send(
      'initialize',
      { clientInfo: { name: 'turncompass', title: 'TurnCompass', version: '3.1.0-beta.1' },
        ...(inspectHooks ? { capabilities: { experimentalApi: true } } : {}) },
      1,
    );
  });
}
export const effortNames = {
  low: 'Light',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra High',
  max: 'Max',
  ultra: 'Ultra',
  persistent: 'Persistent',
};
const validModel = /^gpt-\d+(?:\.\d+)?-(astra|sol|luna|terra)$/;
export function modelTitle(id) {
  return id
    .replace(/^gpt-/, 'GPT-')
    .replace(/-(astra|sol|luna|terra)$/, (s, v) => ' ' + v[0].toUpperCase() + v.slice(1));
}
let lastCatalog,
  expiry = 0,
  loading = null;
export async function models() {
  if (lastCatalog && expiry > Date.now()) return lastCatalog;
  if (loading) return loading;
  loading = (async () => {
    const [answer] = await query([
      ['model/list', { modelProvider: 'openai', includeHidden: false, limit: 100 }],
    ]);
    const rows = answer.data
      .filter((x) => !x.hidden && validModel.test(x.model))
      .map((x) => ({
        id: x.model,
        label: modelTitle(x.model),
        levels: x.supportedReasoningEfforts
          .map((y) => y.reasoningEffort)
          .filter((s) => Object.hasOwn(effortNames, s)),
        defaultLevel: x.defaultReasoningEffort,
      }))
      .filter((x) => x.levels.length);
    if (!rows.length) throw new Error('没有发现可用的 GPT 模型，请检查 Codex 登录。');
    lastCatalog = rows;
    expiry = Date.now() + 300000;
    return rows;
  })();
  try {
    return await loading;
  } finally {
    loading = null;
  }
}
export async function list(cursor = '') {
  const [r] = await query([
    [
      'thread/list',
      {
        limit: 60,
        modelProviders: [],
        sortKey: 'updated_at',
        sourceKinds: ['cli', 'vscode', 'appServer'],
        useStateDbOnly: true,
        ...(cursor ? { cursor } : {}),
      },
    ],
  ]);
  return {
    items: r.data
      .filter((x) => uuid(x.id))
      .map((t) => ({ id: t.id, title: threadTitle(t), project: projectName(t), time: t.updatedAt })),
    cursor: r.nextCursor || '',
  };
}
function threadTitle(t) {
  return scrub(t.name || t.preview || '未命名会话')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}
function projectName(t) {
  const part = t.cwd?.split('/').filter(Boolean).at(-1);
  return part && part !== home.split('/').at(-1) ? scrub(part) : '';
}
export function projectMessages(data) {
  const pages = historyPages(scrub);
  pages.consume({ data: [...data].reverse() });
  return pages.result();
}
export async function thread(id) {
  if (!uuid(id)) throw new Error('未收到有效会话编号，请选择会话。');
  const pages = historyPages(scrub);
  // In the Codex turn API summary omits tool payloads but preserves the full
  // text of user messages and final responses. Cursor order is oldest first.
  const next = (cursor) => [
    'thread/turns/list',
    {
      threadId: id,
      limit: 32,
      itemsView: 'summary',
      sortDirection: 'asc',
      ...(cursor ? { cursor } : {}),
    },
  ];
  const [info] = await query([['thread/read', { threadId: id }], next()], (r, index, requests) => {
    if (!index) {
      if (r?.thread?.id !== id) throw Error('会话不匹配，请刷新。');
      return r;
    }
    const cursor = pages.consume(r);
    if (cursor) requests.push(next(cursor));
    return null;
  });
  return {
    id,
    title: threadTitle(info.thread),
    project: projectName(info.thread),
    time: info.thread.updatedAt,
    ...pages.result(),
  };
}
const schema = JSON.parse(readFileSync(join(dir, 'answer.json'), 'utf8'));
const notesPrompt = readFileSync(join(dir, 'notes.txt'), 'utf8');
const directions = readFileSync(join(dir, 'turncompass.txt'), 'utf8');
const reviewPrompt = readFileSync(join(dir, 'review.txt'), 'utf8');
const effortLimits = {
  low: 240,
  medium: 360,
  high: 600,
  xhigh: 900,
  max: 1500,
  ultra: 1800,
  persistent: 7200,
};
export const scopes = ['按需判断', '只读分析', '只给方案', '本地实现'];
export const prefs = ['平衡', '速度优先', '质量优先'];
function oneOf(value, values) {
  if (!values.includes(value)) throw new Error('不支持的配置，请重新选择。');
  return value;
}
export function prepare(x) {
  const fields = {
    scope: oneOf(x.scope, scopes),
    preference: oneOf(x.preference, prefs),
    goal: scrub(x.goal).trim(),
    context: scrub(x.context).trim(),
    supplement: scrub(x.supplement).trim(),
  };
  if (fields.goal.length > 5000) throw new Error('目标最多 5,000 字。');
  if (fields.supplement.length > 100000) throw Error('补充材料超过 100,000 字，请精简后再试。');
  // Explicit goals always win, including goals restored from 2.x. Only supply
  // an intent when the field is blank. The model interprets the actual content.
  if (!fields.goal) {
    if (fields.context.trim()) {
      fields.goal = '复盘这段会话，找出最后确认的进度、遗漏和已排除的方案。给我一条能推进任务的下一步指令。';
    } else if (fields.supplement.trim()) {
      fields.goal = '根据补充材料判断目标和约束，给我一条能推进任务的下一步指令。没有足够依据时，先列出需要确认的关键问题。';
    } else throw new Error('请描述目标、获取会话或添加补充材料。');
  }
  return fields;
}
export function analysisArgs(model, level, output, stage = 'final') {
  if (!validModel.test(model) || !Object.hasOwn(effortNames, level))
    throw new Error('模型或推理档位无效。');
  return [
    '--no-daemon',
    'exec',
    '--ignore-user-config',
    '--skip-git-repo-check',
    '--ephemeral',
    '-s',
    'read-only',
    ...disabled,
    '--disable',
    'shell_tool',
    '--disable',
    'unified_exec',
    '-c',
    'web_search="disabled"',
    '-c',
    'project_doc_max_bytes=0',
    '-c',
    'model_reasoning_effort="' + level + '"',
    '-m',
    model,
    '--output-schema',
    join(dir, stage === 'notes' ? 'notes.json' : stage === 'review' ? 'review.json' : 'answer.json'),
    '-o',
    output,
    '-',
  ];
}
function modelFailure(log) {
  if (/context_length_exceeded|exceeds.*context|context window|input too long/i.test(log))
    return '该模型无法容纳本段材料。已停止，未在丢弃部分会话后生成建议。请换用更长上下文模型。';
  if (/quota|usage limit|usage_limit|rate limit|rate_limit|429 Too Many/i.test(log))
    return '模型额度不足或达到请求限制。请稍后再试或改选模型。';
  if (/unauthorized|not logged in|login required|401 |signed out/i.test(log))
    return '请先登录 Codex CLI，或检查当前账户的模型权限。';
  if (/not supported|unsupported|invalid value|invalid model|not available|not found/i.test(log))
    return 'CLI 或账号未接受该模型或档位。请改选，系统不会自动降档。';
  if (/timeout|timed out|network|connection|disconnect/i.test(log))
    return '模型连接中断，请检查网络后重试。';
  return '模型未返回有效结果。请检查 CLI 登录、可用额度和网络，或更换档位。';
}
export function checkResult(o) {
  const p = schema.properties;
  if (
    !o ||
    schema.required.some((k) =>
      p[k].type === 'string'
        ? typeof o[k] !== 'string' || !o[k].trim()
        : !Array.isArray(o[k]) || !o[k].length || o[k].some((s) => typeof s !== 'string'),
    )
  )
    throw new Error('模型没有返回完整指令，请重试。');
  if (
    !p.model.enum.includes(o.model) ||
    !p.effort.enum.includes(o.effort) ||
    (o.effort === 'Persistent' && o.model !== 'GPT-6.3 Astra')
  )
    throw new Error('模型返回了不匹配的建议，请重试。');
  return Object.fromEntries(
    schema.required.map((k) => [k, Array.isArray(o[k]) ? o[k].map(scrub) : scrub(o[k])]),
  );
}
export async function runAnalysis(input, signal, onProgress) {
  const fields = prepare(input),
    { model, level } = input;
  const catalog = await models();
  if (!catalog.some((m) => m.id === model && m.levels.includes(level)))
    throw new Error('此模型没有提供所选档位，请刷新后再选。');
  if (signal.aborted) throw new Error('已取消分析。');
  return analyzeAll(
    fields,
    (stage, body) => runPart(model, level, stage, body, signal),
    signal,
    onProgress,
  );
}
export function reviewTask(model, level, fields, signal) {
  return runPart(model, level, 'review', fields, signal);
}
async function runPart(model, level, stage, fields, signal) {
  if (signal.aborted) throw new Error('已取消分析。');
  const cwd = temp(),
    output = join(cwd, 'result-' + randomUUID() + '.json');
  try {
    const child = launch(analysisArgs(model, level, output, stage), cwd);
    let tail = '',
      expired = false;
    child.stdout.resume();
    child.stderr.on('data', (buf) => {
      tail = (tail + buf.toString()).slice(-2500);
    });
    const halt = () => stop(child);
    signal.addEventListener('abort', halt, { once: true });
    const timer = setTimeout(() => {
      expired = true;
      halt();
    }, effortLimits[level] * 1000);
    const ended = new Promise((res, rej) => {
      child.once('error', () => rej(new Error('无法启动本机 Codex。')));
      child.once('close', res);
    });
    const template = stage === 'notes' ? notesPrompt : stage === 'review' ? reviewPrompt : directions;
    child.stdin.end(template + '\n' + JSON.stringify(fields));
    let code;
    try {
      code = await ended;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', halt);
    }
    if (signal.aborted) throw new Error('已取消分析。');
    if (expired) throw new Error('到达本次分析时间上限，请缩短上下文后重试。');
    if (code !== 0 || !existsSync(output)) throw new Error(modelFailure(tail));
    let result;
    try {
      result = JSON.parse(readFileSync(output, 'utf8'));
    } catch {
      throw new Error('返回的数据格式不完整，请重试。');
    }
    if (stage === 'review') return result;
    return stage === 'notes' ? { notes: scrub(result.notes) } : checkResult(result);
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}

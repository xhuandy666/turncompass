// Optional, user-initiated snapshot of the workspace of the *bound* thread.
// No filesystem path is accepted from the iframe.
import { open, lstat, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import { basename, join, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { query, uuid, scrub } from './codex.mjs';
const exec = promisify(execFile);
async function git(root, args) {
  try {
    const r = await exec(
      '/usr/bin/git',
      [
        '--no-pager',
        '--no-optional-locks',
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'core.fsmonitor=false',
        '-c',
        'log.showSignature=false',
        '-C',
        root,
        ...args,
      ],
      {
        timeout: 3500,
        maxBuffer: 65536,
        env: {
          PATH: '/usr/bin:/bin',
          HOME: homedir(),
          GIT_CONFIG_NOSYSTEM: '1',
          GIT_CONFIG_GLOBAL: '/dev/null',
          GIT_TERMINAL_PROMPT: '0',
          GIT_NO_LAZY_FETCH: '1',
          GIT_OPTIONAL_LOCKS: '0',
        },
      },
    );
    return r.stdout.trim();
  } catch {
    return '';
  }
}
export async function projectSummary(path) {
  if (!isAbsolute(path || '')) throw Error('本会话没有可用的项目目录。');
  const root = await realpath(path);
  if ([homedir(), '/', '/Users', '/private/tmp', '/Applications'].includes(root))
    throw Error('当前目录不是具体项目，请改用文档节选。');
  let parts = [];
  const meta = await lstat(join(root, '.git')).catch(() => null);
  if (meta && !meta.isSymbolicLink() && (meta.isDirectory() || meta.isFile())) {
    const ref = await git(root, ['rev-parse', '--abbrev-ref', 'HEAD']);
    const recent = await git(root, ['log', '-5', '--pretty=%h %s', '--no-decorate']);
    if (ref) parts.push('分支 ' + ref.slice(0, 140));
    if (recent) parts.push('最近提交\n' + scrub(recent).slice(0, 800));
  }
  for (const name of ['HANDOFF.md', 'README.md', 'AGENTS.md', 'CHANGELOG.md']) {
    let f;
    try {
      const p = join(root, name);
      if (!(await lstat(p)).isFile()) continue;
      f = await open(p, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      if (!(await f.stat()).isFile()) continue;
      const b = Buffer.alloc(18000);
      const { bytesRead } = await f.read(b, 0, b.length, 0);
      if (b.subarray(0, bytesRead).includes(0)) continue;
      const txt = scrub(b.toString('utf8', 0, bytesRead))
        .slice(0, name === 'CHANGELOG.md' ? 800 : 1600)
        .trim();
      if (txt) parts.push(name + ' · 节选\n' + txt);
    } catch {
    } finally {
      await f?.close();
    }
  }
  if (!parts.length) throw Error('当前工作目录没有可用的根目录说明或 Git 记录。可改用加文档。');
  return {
    name: scrub(basename(root)),
    text: ['项目 · ' + scrub(basename(root)), ...parts].join('\n\n'),
  };
}
export async function boundProject(id) {
  if (!uuid(id)) throw Error('请在已绑定的项目会话中使用。');
  const [meta] = await query([['thread/read', { threadId: id }]]);
  if (meta.thread.id !== id) throw Error('无法确认会话，暂不读取项目。');
  return projectSummary(meta.thread.cwd);
}

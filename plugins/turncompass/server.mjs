// TurnCompass local MCP Apps host. No listening sockets or URL-accessible data.
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Service, commands } from './service.mjs';
import { pilotWrites } from './pilot.mjs';
const controls = ['start', 'cancel', 'revise', 'clear', 'edit', 'preferences', ...pilotWrites];
import { shutdown } from './codex.mjs';
const desktop = process.argv[2] === '--desktop';
const service = new Service({ desktop });
const uri = 'ui://turncompass/turncompass-31-beta1.html';
const mimeType = 'text/html;profile=mcp-app';
const read = (file) => readFileSync(join(import.meta.dirname, file), 'utf8');
const icon = {
  src: 'data:image/svg+xml;base64,' + Buffer.from(read('assets/logo.svg')).toString('base64'),
  mimeType: 'image/svg+xml',
};
const app = { name: 'turncompass', title: 'TurnCompass', version: '3.1.0-beta.1', icons: [icon] };
const toolMeta = {
  ui: { resourceUri: uri, visibility: ['model', 'app'] },
  'openai/ui': { entrypoints: [{ type: 'thread' }] },
  'openai/outputTemplate': uri,
};
const tools = [
  {
    name: 'panel',
    title: 'TurnCompass',
    icons: [icon],
    description: '在本地会话侧栏打开 TurnCompass。只在用户要求打开此面板时使用，不开启监督。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: {
      title: 'TurnCompass',
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    _meta: toolMeta,
  },
  {
    name: 'turncompass_query',
    title: 'TurnCompass · 读取',
    description: '供面板读取本机会话和分析状态。',
    inputSchema: {
      type: 'object',
      properties: {
        op: {
          type: 'string',
          enum: commands.filter(
            (x) => !controls.includes(x),
          ),
        },
        data: { type: 'object' },
      },
      required: ['op'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { ui: { visibility: ['app'] }, 'openai/widgetAccessible': true },
  },
  {
    name: 'turncompass_control',
    title: 'TurnCompass · 操作',
    description: '用户在面板中确认分析、控制监督、调整偏好或修改本机记录。',
    inputSchema: {
      type: 'object',
      properties: {
        op: { type: 'string', enum: controls },
        data: { type: 'object' },
      },
      required: ['op'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    _meta: { ui: { visibility: ['app'] }, 'openai/widgetAccessible': true },
  },
];
function page() {
  const html = read('ui/index.html')
    .replace('href="../assets/logo.svg"', 'href="' + icon.src + '"')
    .replace(
      '<link rel="stylesheet" href="panel.css">',
      () => '<style>' + read('ui/panel.css') + '</style>',
    )
    .replace(
      /<script src="(bridge|pilot|panel)\.js"><\/script>/g,
      (_, f) => '<script>' + read('ui/' + f + '.js') + '</script>',
    );
  return {
    uri,
    mimeType,
    text: html,
    _meta: {
      ui: {
        csp: { connectDomains: [], resourceDomains: [] },
        permissions: { clipboardWrite: {} },
        prefersBorder: false,
      },
      'openai/ui': {
        availableDisplayModes: ['inline', 'fullscreen'],
        preferredDisplayMode: 'fullscreen',
      },
    },
  };
}
function payload(value) {
  // MCP _meta is visible to the application, not included in assistant-visible content.
  return { content: [{ type: 'text', text: '已返回面板。' }], _meta: { 'turncompass/result': value } };
}
function error(code, message) {
  return Object.assign(new Error(message), { code });
}
async function rpc(method, p) {
  if (desktop) {
    if (method !== 'native') throw error(-32601, '客户端请求错误。');
    return service.handle({}, p.op, p.data);
  }
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'].includes(
          p.protocolVersion,
        )
          ? p.protocolVersion
          : '2025-11-25',
        serverInfo: app,
        capabilities: { tools: {}, resources: {} },
      };
    case 'ping':
      return {};
    case 'tools/list':
      return { tools };
    case 'resources/list':
      return { resources: [{ uri, name: 'TurnCompass', mimeType }] };
    case 'resources/templates/list':
      return { resourceTemplates: [] };
    case 'resources/read':
      if (p.uri !== uri) throw error(-32002, '未找到面板资源。');
      return { contents: [page()] };
    case 'tools/call': {
      const tool = tools.find((t) => t.name === p.name);
      if (!tool) throw error(-32602, '找不到指定工具。');
      if (p.name === 'panel')
        return { content: [{ type: 'text', text: 'TurnCompass' }], _meta: { 'turncompass/ready': true } };
      const { op, data } = p.arguments ?? {};
      if (!tool.inputSchema.properties.op.enum.includes(op)) throw error(-32602, '请求类型错误。');
      try {
        return payload(await service.handle(p._meta ?? {}, op, data));
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: e.message || '请求失败。' }] };
      }
    }
    default:
      throw error(-32601, '未支持的操作。');
  }
}
const io = createInterface({ input: process.stdin, crlfDelay: Infinity });
let closing = false;
function reply(message) {
  if (!closing) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
}
io.on('line', async (line) => {
  let q;
  try {
    q = JSON.parse(line);
  } catch {
    reply({ id: null, error: { code: -32700, message: 'Invalid JSON' } });
    return;
  }
  if (!q || q.id == null) return;
  try {
    reply({ id: q.id, result: await rpc(q.method, q.params || {}) });
  } catch (e) {
    reply({
      id: q.id,
      error: { code: Number.isInteger(e.code) ? e.code : -32603, message: e.message || '请求失败。' },
    });
  }
});
function close() {
  if (closing) return;
  closing = true;
  service.dispose();
  shutdown();
  io.close();
  process.stdin.destroy();
  setTimeout(() => process.exit(0), 2200).unref();
}
io.on('close', close);
process.on('SIGTERM', close);
process.on('SIGINT', close);
process.stdout.on('error', close);

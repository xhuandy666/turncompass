/* No dependency on browser globals outside MCP Apps or our signed WKWebView. */
'use strict';
const TurnCompassBridge = (() => {
  const desktop = !!window.webkit?.messageHandlers?.native && location.protocol === 'file:';
  const native = (op, data = {}) => window.webkit.messageHandlers.native.postMessage({ op, ...data });
  const writing = new Set([
    'start',
    'cancel',
    'revise',
    'clear',
    'edit',
    'preferences',
    'pilotArm',
    'pilotStop',
    'pilotClear',
    'pilotResume',
    'pilotPause',
    'pilotPulse',
    'pilotDispatch',
  ]);
  let seq = 0,
    caps = {},
    origin = null;
  const pending = new Map();
  function transmit(m) {
    window.parent.postMessage({ jsonrpc: '2.0', ...m }, origin || '*');
  }
  function rpc(method, params, ms = 30000) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(
          Error(
            method === 'ui/message'
              ? '未收到回执，请先核对左侧会话和草稿，避免重复操作。'
              : '客户端响应超时，请刷新面板后重试。',
          ),
        );
      }, ms);
      pending.set(id, { resolve, reject, timer });
      transmit({ id, method, params });
    });
  }
  function view(context) {
    if (context?.theme) document.documentElement.dataset.theme = context.theme;
    if (context?.locale) document.documentElement.lang = context.locale;
  }
  function listen(event) {
    if (event.source !== window.parent || event.source === window || (origin && event.origin !== origin))
      return;
    const m = event.data;
    if (!m || m.jsonrpc !== '2.0') return;
    if (m.method === 'ui/notifications/host-context-changed') {
      view(m.params);
      return;
    }
    if (m.method === 'ui/resource-teardown' && m.id != null) {
      transmit({ id: m.id, result: {} });
      return;
    }
    const call = pending.get(m.id);
    if (!call || m.method) return;
    if (!origin && event.origin && event.origin !== 'null') origin = event.origin;
    clearTimeout(call.timer);
    pending.delete(m.id);
    if (m.error) call.reject(Error(m.error.message || '客户端拒绝请求。'));
    else call.resolve(m.result);
  }
  async function initialize() {
    if (desktop) {
      const theme = matchMedia('(prefers-color-scheme: dark)');
      const redraw = () => view({ theme: theme.matches ? 'dark' : 'light' });
      redraw();
      theme.addEventListener('change', redraw);
      return;
    }
    if (window.parent === window) throw Error('请从 Codex 会话右侧打开 TurnCompass。');
    window.addEventListener('message', listen);
    const hello = await rpc(
      'ui/initialize',
      {
        appInfo: { name: 'turncompass', version: '3.1.0-beta.1' },
        appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] },
        protocolVersion: '2026-01-26',
      },
      12000,
    );
    caps = hello.hostCapabilities || {};
    view(hello.hostContext);
    transmit({ method: 'ui/notifications/initialized', params: {} });
  }
  async function call(op, data = {}) {
    if (desktop) return native('backend', { opname: op, data });
    const r = await rpc(
      'tools/call',
      { name: writing.has(op) ? 'turncompass_control' : 'turncompass_query', arguments: { op, data } },
      ['current', 'select'].includes(op) ? 120000 : 30000,
    );
    if (r?.isError) throw Error(r.content?.find((s) => s.type === 'text')?.text || '插件请求失败。');
    const v = r?._meta?.['turncompass/result'];
    if (!v) throw Error('没有收到面板私有数据，请关闭并重新打开面板。');
    return v;
  }
  function supportsDraft() {
    return !desktop && !!caps.message?.text && !!caps.experimental?.['openai/message'];
  }
  async function draft(text, target = 'active') {
    if (!text.trim()) throw Error('请先准备 Prompt。');
    if (desktop) {
      if (target !== 'new') throw Error('当前会话草稿仅能在 Codex 面板内使用。');
      return native('draft', { text });
    }
    // In the base protocol ui/message sends immediately. Do not use without this extension.
    if (!supportsDraft()) throw Error('宿主没有声明草稿接口。请复制后粘贴。');
    if (!['active', 'new'].includes(target)) throw Error('请选择正确的草稿目标。');
    const response = await rpc(
      'ui/message',
      {
        role: 'user',
        content: [{ type: 'text', text }],
        _meta: { 'openai/message': { target, send: false } },
      },
      9500,
    );
    if (response?.isError) throw Error('草稿未写入，请查看输入框后手动复制。');
    return true;
  }
  // Only a panel action that starts/resumes full supervision may use this.
  // The host owns delivery. Never retry a missing acknowledgement.
  async function sendActive(text) {
    if (!supportsDraft() || !text.trim()) throw Error('请在左侧手动发送。');
    const r = await rpc(
      'ui/message',
      {
        role: 'user',
        content: [{ type: 'text', text }],
        _meta: { 'openai/message': { target: 'active', send: true } },
      },
      12000,
    );
    if (r?.isError) throw Error('客户端未能发送，请先核对左侧记录。');
  }
  async function copy(text) {
    if (desktop) return native('copy', { text });
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const tmp = document.createElement('textarea');
      tmp.value = text;
      tmp.style.position = 'fixed';
      tmp.style.left = '-3000px';
      document.body.append(tmp);
      tmp.select();
      try {
        return document.execCommand('copy');
      } finally {
        tmp.remove();
      }
    }
  }
  return { desktop, native, initialize, call, draft, copy, supportsDraft, sendActive };
})();

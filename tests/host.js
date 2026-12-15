// Simulated MCP Apps host contract test. Never posts to a running user chat.
const requests = [],
  t = document.querySelector('iframe'),
  caps = window.testMode !== 'unsupported';
const tid = 'aaaa0000-bbbb-4ccc-abcd-123456789012';
const expected =
  '请只调整首页按钮颜色。沿用已有主题中的蓝色，保留其他布局和交互，检查文字对比度及按下状态。';
const record = {
  id: 'a1',
  time: Date.now(),
  input: { goal: '调整首页按钮颜色', context: '测试上下文' },
  model: 'gpt-6.3-astra',
  level: 'high',
  result: {
    title: '首页配色微调',
    model: 'GPT-6.2 Sol',
    effort: 'Medium',
    reason: '只需复用现有主题色并检查按钮状态，常规推理就足够。',
    diagnosis: '项目已有蓝色主题，需确认按钮是页面专属还是共享组件，避免影响其他页面。',
    steps: ['定位按钮', '确认主题色'],
    checks: ['检查按钮各状态', '确认其他页面颜色不变'],
    prompt: expected,
  },
};
function check(y, label) {
  if (!y) throw Error(label);
}
const ready = () => {
  document.body.dataset.result = 'pass';
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
window.onunhandledrejection = (ev) => (document.body.dataset.result = ev.reason.message);
window.addEventListener('message', ({ data: m, source }) => {
  if (m?.jsonrpc !== '2.0' || source !== t.contentWindow || m.id == null) return;
  const answer = (result) => source.postMessage({ jsonrpc: '2.0', id: m.id, result }, '*');
  if (m.method === 'ui/initialize')
    return answer({
      protocolVersion: '2026-01-26',
      hostInfo: { name: 'test', version: '1' },
      hostContext: { theme: window.theme },
      hostCapabilities: { message: { text: {} }, experimental: caps ? { 'openai/message': {} } : {} },
    });
  if (m.method === 'ui/message') {
    requests.push(m.params);
    return answer({});
  }
  if (m.method !== 'tools/call') throw Error('unexpected method');
  const { op, data } = m.params.arguments;
  const levels = {
    low: 'Light',
    medium: 'Medium',
    high: 'High',
    xhigh: 'Extra High',
    max: 'Max',
    ultra: 'Ultra',
    persistent: 'Persistent',
  };
  const state = {
    init: {
      settings: { model: 'gpt-6.3-astra', level: 'high', auto: true, save: true, preference: '平衡' },
      levels,
      threadId: tid,
    },
    models: {
      models: [
        {
          id: 'gpt-6.3-astra',
          label: 'GPT-6.3 Astra',
          levels: Object.keys(levels),
          defaultLevel: 'medium',
        },
        {
          id: 'gpt-6.2-sol',
          label: 'GPT-6.2 Sol',
          levels: Object.keys(levels).slice(0, 6),
          defaultLevel: 'low',
        },
      ],
    },
    current: {
      id: tid,
      title: '示例项目 · 调整首页按钮配色',
      count: 66,
      complete: true,
      bytes: 115899,
      chars: 35204,
      pages: 3,
      snapshot: 'snapshot123',
      fingerprint: 'stable',
      project: 'demo',
    },
    preview: {
      text:
        '【第 ' +
        (1 + (data?.index || 0) * 22) +
        ' 轮】\n用户　请检查按钮颜色。\n助手　这一页已经有蓝色主题。',
    },
    clean: data,
    preferences: data,
    start: { id: 'a1', status: 'running', ...data, started: Date.now() },
    poll: { id: 'a1', status: 'done', record },
    edit: { favorite: true },
  };
  check(state[op], 'unexpected op ' + op);
  if(window.testMode==='interactions' && op==='current'){
    window.loads=(window.loads||0)+1;
    state.current.snapshot='snapshot'+window.loads;
  }
  if (op === 'start' && window.testMode==='interactions') window.started=data;
  else if (op === 'start') {
    check(data.level === 'high' && data.model === 'gpt-6.3-astra', 'settings');
    check(data.snapshot === 'snapshot123', 'full context');
  }
  answer({ _meta: { 'turncompass/result': state[op] } });
});
t.addEventListener('load', async () => {
  const w = t.contentWindow,
    d = t.contentDocument,
    $ = (id) => d.getElementById(id);
  for (let n = 0; n < 80 && !w.turncompassReady; n++) await wait(20);
  check(w.turncompassReady, 'boot ' + $('bootReason').textContent);
  check(!d.querySelector('#local'), 'local rules should be gone');
  check($('include').checked && $('ctxTitle').textContent.includes('示例项目'), 'auto load');
  $('goal').value = '把 示例项目 首页的主按钮改成蓝色，复用已有主题，其他页面保持原样。';
  $('goal').dispatchEvent(new Event('input'));
  if (window.testMode === 'scope' || window.testMode === 'pref') {
    $('analysisOptions').open=true;
    await wait(40);
    $(window.testMode + 'Help').click();
    await wait(220);
    ready();
    return;
  }
  if (window.testMode === 'input') {
    ready();
    return;
  }
  if (window.testMode === 'expand') {
    $('contextHead').click();
    for (let k = 0; k < 100 && !d.querySelector('#content textarea:not([disabled])'); k++) await wait(20);
    check($('dialog').open && d.querySelector('#content textarea')?.value, 'preview');
    ready();
    return;
  }
  $('generate').click();
  for (let k = 0; k < 100 && $('answer').hidden; k++) await wait(20);
  check($('prompt').value === expected, 'answer');
  if (window.testMode === 'result') {
    ready();
    return;
  }
  $('prompt').value += ' 已编辑！';
  $('prompt').dispatchEvent(new Event('input'));
  $('apply').click();
  await wait(60);
  if (caps) {
    check(requests.length === 1, 'must write once');
    const opts = requests[0]._meta['openai/message'];
    check(opts.target === 'active' && opts.send === false, 'active draft only');
    check(requests[0].content[0].text === expected + ' 已编辑！', 'edits');
    $('apply').click();
    await wait(20);
    check(requests.length === 1 && $('dialog').open, 'prevent duplicates');
    $('dismiss').click();
    $('freshDraft').click();
    await wait(50);
    check(
      requests.length === 2 &&
        requests[1]._meta['openai/message'].send === false &&
        requests[1]._meta['openai/message'].target === 'new',
      'new draft only',
    );
  } else check(requests.length === 0 && $('apply').disabled, 'never send without extension');
  check(d.documentElement.scrollWidth <= w.innerWidth, 'overflow');
  ready();
});

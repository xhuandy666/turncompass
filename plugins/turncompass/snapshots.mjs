import { randomUUID } from 'node:crypto';
import { hash, splitText, needsPass } from './conversation.mjs';
import { scrub } from './codex.mjs';

// Keep large transcripts out of the tool response, history file and iframe.
// Capability tokens are scoped to the host thread and checked on every read.
export class Sessions {
  #map = new Map();
  put(key, x) {
    const { text: raw = '', ...props } = x;
    const text = String(raw);
    const fingerprint = hash(text);
    const saved = this.#map.get(key) || new Map();
    for (const [id, v] of saved) {
      if (
        v.meta.id === props.id &&
        v.meta.fingerprint === fingerprint &&
        !!props.edited === !!v.meta.edited
      ) {
        saved.delete(id);
        saved.set(id, v);
        // Status and title may change before any message text does.
        v.meta = { ...v.meta, time: props.time, title: props.title, awaitingAnswer: props.awaitingAnswer };
        return { ...v.meta };
      }
    }
    const pages = splitText(text, 12000);
    const meta = {
      ...props,
      fingerprint,
      chars: text.length,
      bytes: Buffer.byteLength(JSON.stringify(text)),
      pages: pages.length,
      large: needsPass(text),
      snapshot: randomUUID(),
    };
    saved.set(meta.snapshot, { meta, pages });
    while (saved.size > 4) saved.delete(saved.keys().next().value);
    this.#map.set(key, saved);
    return meta;
  }
  get(key, id) {
    const v = this.#map.get(key)?.get(id);
    if (!v) throw Error('会话预览已过期，请重新获取会话。补充材料仍保留。');
    return v;
  }
  page(key, id, index) {
    const { pages } = this.get(key, id);
    if (!Number.isInteger(index) || index < 0 || index >= pages.length) throw Error('预览页码无效。');
    return { text: pages[index], index };
  }
  edit(key, id, index, newText) {
    this.page(key, id, index);
    if (typeof newText !== 'string' || newText.length > 24000) throw Error('单页编辑最多 24,000 字。');
    const { meta, pages } = this.get(key, id),
      copy = pages.slice();
    copy[index] = scrub(newText);
    return this.put(key, { ...meta, edited: true, text: copy.join('') });
  }
  clear(key) {
    this.#map.delete(key);
  }
}

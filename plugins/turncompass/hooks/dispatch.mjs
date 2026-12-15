// No logging, no hooks on the nested review, and no action for unarmed chats.
import { existsSync } from 'node:fs';
import { PilotStore } from '../pilot-store.mjs';

let cancelled = false;
async function handle() {
  const store = new PilotStore();
  if (!existsSync(store.dir)) return {};
  let raw = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    raw += chunk;
    if (raw.length > 2_000_000) return {};
  }
  const event = JSON.parse(raw);
  if (!event.session_id || !existsSync(store.path(event.session_id))) return {};
  const [{ Pilot }, { shutdown }] = await Promise.all([import('../pilot.mjs'), import('../codex.mjs')]);
  const pilot = new Pilot();
  // The nested CLI has its own process group. On host cancellation terminate
  // that group and leave the user in control, even during a network request.
  const cancel = () => {
    cancelled = true;
    shutdown();
    pilot.event({ ...event, hook_event_name: 'Interrupt' }).catch(() => {});
  };
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(name, cancel);
  return pilot.event(event);
}
process.stdout.on('error', () => process.exit(0));
try {
  const result = await handle();
  process.stdout.write(JSON.stringify(cancelled ? {} : result) + '\n');
} catch {
  // Never issue a continuation on a malformed payload or failed transaction.
  process.stdout.write('{}\n');
}

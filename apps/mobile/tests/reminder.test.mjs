import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function reminders() {
  const listeners = {};
  const notices = new Map();
  const events = [];
  const self = {
    addEventListener(name, callback) { listeners[name] = callback; },
    registration: {
      async showNotification(title, options) {
        await Promise.resolve();
        notices.set(options.tag, { title, ...options, close: () => notices.delete(options.tag) });
      },
      async getNotifications({ tag }) { return notices.has(tag) ? [notices.get(tag)] : []; },
    },
    clients: {
      async get(id) {
        if (id === 'closed') return;
        return { postMessage: value => events.push([id, value]), focus: () => events.push([id, 'focus']) };
      },
      openWindow: path => events.push(['open', path]),
    },
  };
  runInNewContext(readFileSync(new URL('../public/reminder.js', import.meta.url), 'utf8'), { self });
  const dispatch = (name, event) => new Promise(resolve => listeners[name]({ ...event, waitUntil: resolve }));
  return {
    notices, events,
    send: (id, data) => dispatch('message', { source: { id }, data }),
    click: notification => dispatch('notificationclick', { notification }),
  };
}

test('solo un aviso por pestaña y al volver se retira incluso si seguía publicándose', async () => {
  const { notices, send } = reminders();
  await Promise.all([send('a', 'show-assistance'), send('a', 'show-assistance'), send('b', 'show-assistance')]);
  assert.equal(notices.size, 2);
  await Promise.all([send('a', 'show-assistance'), send('a', 'hide-assistance')]);
  assert.deepEqual([...notices.keys()], ['assistance-b']);
});

test('el toque vuelve a la pestaña de origen, sin enviar datos del servicio en el aviso', async () => {
  const { notices, send, click, events } = reminders();
  await send('a', 'show-assistance');
  const notice = notices.get('assistance-a');
  assert.deepEqual(Object.keys(notice.data), ['clientId']);
  await click(notice);
  assert.deepEqual(events, [['a', 'open-assistance'], ['a', 'focus']]);
  assert.equal(notices.size, 0);
});

test('si se cerró la pestaña no reutiliza una sesión distinta', async () => {
  const { notices, send, click, events } = reminders();
  await send('closed', 'show-assistance');
  await click(notices.get('assistance-closed'));
  assert.deepEqual(events, [['open', '/']]);
});

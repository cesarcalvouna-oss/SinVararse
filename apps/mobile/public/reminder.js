// Local reminders only. Never intercept requests or cache account data.
let updates = Promise.resolve();
self.addEventListener('message', event => {
  if (!event.source || !event.source.id) return;
  const clientId = event.source.id;
  const tag = `assistance-${clientId}`;
  updates = updates.then(async () => {
    if (event.data === 'show-assistance') {
      await self.registration.showNotification('Auxilio en curso', {
        tag, data: { clientId }, body: 'Toca para volver al seguimiento en SinVararse.',
        icon: '/favicon.ico', silent: true,
      });
    } else if (event.data === 'hide-assistance') {
      const items = await self.registration.getNotifications({ tag });
      items.forEach(item => item.close());
    }
  }).catch(() => undefined);
  event.waitUntil(updates);
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const client = await self.clients.get(event.notification.data.clientId);
    if (!client) return self.clients.openWindow('/');
    client.postMessage('open-assistance');
    return client.focus();
  })());
});

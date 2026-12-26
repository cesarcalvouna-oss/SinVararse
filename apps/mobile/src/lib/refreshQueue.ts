// Agrupa los avisos recibidos durante una consulta sin perder la última actualización.
export function createRefreshQueue(load: () => Promise<void>) {
  let running = false;
  let pending = false;
  let stopped = false;

  async function refresh() {
    if (stopped) return;
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      do {
        pending = false;
        await load();
      } while (pending && !stopped);
    } finally {
      running = false;
    }
  }

  return { refresh, stop: () => { stopped = true; } };
}

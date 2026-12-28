type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export function encryptedSessionStorage(secure: Store, legacy: Pick<Store, 'removeItem'>): Store {
  // Never restore a stale token from an older, unencrypted installation.
  const cleared = new Map<string, Promise<void>>();
  function purge(key: string) {
    const pending = cleared.get(key);
    if (pending) return pending;
    const removal = legacy.removeItem(key).catch(error => {
      cleared.delete(key);
      throw error;
    });
    cleared.set(key, removal);
    return removal;
  }

  return {
    async getItem(key) {
      await purge(key);
      return secure.getItem(key);
    },
    async setItem(key, value) {
      await purge(key);
      await secure.setItem(key, value);
    },
    async removeItem(key) {
      await secure.removeItem(key);
      await purge(key);
    },
  };
}

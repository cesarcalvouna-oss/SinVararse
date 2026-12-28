import path from 'node:path';
import { fileURLToPath } from 'node:url';

export default {
  turbopack: { root: path.resolve(fileURLToPath(new URL('..', import.meta.url))) },
};

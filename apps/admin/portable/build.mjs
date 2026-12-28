import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const project = process.argv[2];
if (!/^[a-z0-9]{20}$/.test(project ?? '')) {
  throw new Error('Usa npm run portable -- IDENTIFICADOR_DEL_PROYECTO');
}
const origin = `https://${project}.supabase.co`;
const publicKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
if (publicKey && (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey)
    || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '') !== origin)) {
  throw new Error('Verifica la URL del proyecto y usa únicamente la clave publishable.');
}
const { outputFiles } = await build({
  entryPoints: ['portable/main.tsx'],
  write: false,
  bundle: true,
  platform: 'browser',
  minify: true,
  target: 'es2020',
  define: {
    SUPABASE_ORIGIN: JSON.stringify(origin),
    PUBLIC_CONFIG: JSON.stringify(Buffer.from(publicKey ?? '').toString('base64')),
    'process.env.NODE_ENV': '"production"',
  },
  legalComments: 'inline',
});
const script = outputFiles[0].text;
const hash = createHash('sha256').update(script).digest('base64');
const css = await readFile('app/styles.css', 'utf8');
const logo = await readFile('app/icon.png', 'base64');
const html = `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; connect-src ${origin}; base-uri 'none'; form-action 'none'">
<title>SinVararse · Panel de administrador</title>
<link id="logo" rel="icon" href="data:image/png;base64,${logo}">
<style>${css}</style></head>
<body><div id="root"><main>Abre este archivo con Chrome para iniciar el panel de SinVararse.</main></div>
<script>${script}</script></body></html>`;
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
await writeFile('dist/_headers', `/*
  Cache-Control: no-store
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'
`);

// 하나의 HTML 파일(dist/index.html)로 묶습니다. 인터넷 없이 열 수 있어요.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';

const js = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['chrome90', 'edge90', 'firefox90', 'safari15'],
  write: false,
  legalComments: 'none',
});
const css = await build({ entryPoints: ['src/style.css'], bundle: true, minify: true, write: false });
const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('src/index.html', 'utf8')
  .replace('/*__CSS__*/', () => css.outputFiles[0].text)
  .replace('/*__JS__*/', () => code);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
copyFileSync('dist/index.html', 'launcher/index.html');
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);

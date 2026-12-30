import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const output = new URL('../demo-dist/', import.meta.url);
await mkdir(new URL('dist/', output), { recursive: true });
for (const file of ['index.html', 'site.js', 'site.css', 'visuals.js']) {
  await copyFile(new URL(file, import.meta.url), new URL(file, output));
}
await copyFile(new URL('../style.css', import.meta.url), new URL('style.css', output));
await copyFile(new URL('../dist/index.js', import.meta.url), new URL('dist/index.js', output));
const playground = await readFile(new URL('playground.html', import.meta.url), 'utf8');
await writeFile(new URL('playground.html', output), playground
  .replace('href="/style.css"', 'href="./style.css"')
  .replace("from '/dist/index.js'", "from './dist/index.js'"));

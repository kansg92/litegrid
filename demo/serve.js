import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const routes = new Map([
  ['/', './index.html'],
  ['/index.html', './index.html'],
  ['/site.js', './site.js'],
  ['/site.css', './site.css'],
  ['/visuals.js', './visuals.js'],
  ['/playground.html', './playground.html'],
  ['/style.css', '../style.css'],
  ['/dist/index.js', '../dist/index.js'],
  ['/dist/cell.js', '../dist/cell.js'],
]);
createServer(async (req, res) => {
  const file = routes.get(req.url);
  if (!file) return res.writeHead(404).end();
  try {
    const content = await readFile(new URL(file, import.meta.url));
    const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' : 'text/javascript';
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(content);
  } catch {
    res.writeHead(500).end();
  }
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173'));

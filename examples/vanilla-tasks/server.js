// A tiny local file server, because browsers do not load modules from file:// pages.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const FILES = {
  '/': ['index.html', 'text/html'],
  '/main.js': ['main.js', 'text/javascript'],
  '/app.js': ['app.js', 'text/javascript'],
  '/twin.js': ['twin.js', 'text/javascript'],
  '/node_modules/apptwin/src/index.js': ['node_modules/apptwin/src/index.js', 'text/javascript']
};

createServer(async (request, response) => {
  const file = FILES[request.url];
  if (!file) return response.writeHead(404).end('Not found');
  response.writeHead(200, { 'content-type': `${file[1]}; charset=utf-8` });
  response.end(await readFile(new URL(file[0], import.meta.url)));
}).listen(4174, '127.0.0.1', () => console.log('Open http://127.0.0.1:4174'));

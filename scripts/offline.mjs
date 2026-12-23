import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
// Only the shipped demo is cached. Real apps should choose their own shell/cache policy.
const files = [
  "index.html",
  ...(await readdir("dist/assets")).map((x) => `assets/${x}`),
];
const html = await readFile("dist/index.html", "utf8");
const charset = /<meta\s+charset="UTF-8"\s*\/?\s*>/i;
if (!charset.test(html)) throw new Error("Cannot insert demo CSP: missing charset tag");
await writeFile(
  "dist/index.html",
  html.replace(
    charset,
    `<meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; worker-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">`,
  ),
);
const hash = createHash("sha256");
for (const file of files) hash.update(await readFile(`dist/${file}`));
const token = hash.digest("hex").slice(0, 16);
await writeFile(
  "dist/sw.js",
  `const CACHE='apptwin-morning-${token}';\nconst FILES=${JSON.stringify(files)};\nself.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(p=>new URL(p,self.registration.scope)))).then(()=>self.skipWaiting())));\nself.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('apptwin-morning-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));\nself.addEventListener('fetch',e=>{const url=new URL(e.request.url);const scope=new URL(self.registration.scope);const name=url.href.startsWith(scope.href)?url.href.slice(scope.href.length):null;const allowed=e.request.method==='GET'&&name!==null&&!url.search&&!url.hash&&(FILES.includes(name)||name==='');e.respondWith(allowed?caches.open(CACHE).then(c=>c.match(new URL(name===''?'index.html':name,scope))).then(r=>r||Response.error()):Promise.resolve(Response.error()));});\n`,
);

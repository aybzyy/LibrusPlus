import { createDiary } from './public/diary.js';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = Number(process.env.PORT || 4317);
const origin = 'http://127.0.0.1:' + port;
const gateway = 'https://synergia.librus.pl/gateway/api/2.0/';
const assets = new Map([
  ['/connect',['../bridge/index.html','text/html']], ['/connect.js',['../bridge/connect.js','text/javascript']],
  ['/LibrusPlus.apk',['LibrusPlus.apk','application/vnd.android.package-archive']], ['/diary.js',['diary.js','text/javascript']], ['/', ['index.html', 'text/html']], ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']]
]);
let browser, context, page;
let synchronize = createDiary();
let queue = Promise.resolve();

function clearHistory() {
  synchronize = createDiary();
}

async function begin() {
  if (!browser) {
    const instance = await chromium.launch({ headless: false });
    browser = instance;
    instance.on('disconnected', () => {
      if (browser !== instance) return;
      browser = context = page = undefined;
      clearHistory();
    });
    context = await browser.newContext();
  }
  if (!page || page.isClosed()) page = await context.newPage();
  await page.goto('https://synergia.librus.pl/loguj/portalRodzina', {waitUntil:'commit'});
  await page.bringToFront();
}

class LoginRequired extends Error {}
async function read(endpoint) {
  const response = await context.request.get(gateway + endpoint, {timeout:15000, maxRedirects:0, headers:{'Content-Type':'application/json'}});
  try {
    if ([301,302,303,307,308,401,403].includes(response.status())) throw new LoginRequired();
    if (!response.ok()) throw new Error();
    if (!response.headers()['content-type']?.includes('json')) throw new LoginRequired();
    return await response.json();
  } finally { await response.dispose(); }
}

async function sync() {
  if (!context) return {state:'offline'};
  return synchronize(read);
}

async function handle(path) {
  if (path === '/api/login') { await begin(); return {state:'waiting'}; }
  if (path === '/api/logout') {
    await browser?.close();
    clearHistory();
    return {state:'offline'};
  }
  return sync();
}

const server = http.createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if (req.headers.host !== new URL(origin).host) { res.writeHead(403).end(); return; }
  const asset = assets.get(req.url);
  if (req.method === 'GET' && asset) {
    if (req.url === '/LibrusPlus.apk') res.setHeader('Content-Disposition','attachment; filename=LibrusPlus.apk');
    const data = await readFile(new URL('./public/' + asset[0],import.meta.url));
    res.writeHead(200,{'Content-Type':asset[1]}).end(data);
    return;
  }
  if (!['/api/login','/api/logout','/api/feed'].includes(req.url)) { res.writeHead(404).end(); return; }
  if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-panel'] !== '1') {
    res.writeHead(403).end(); return;
  }
  res.setHeader('Content-Type','application/json');
  const job = queue.then(() => handle(req.url));
  queue = job.catch(() => {});
  try { res.end(JSON.stringify(await job)); }
  catch (e) {
    if (e instanceof LoginRequired || e.message === 'LOGIN') res.end(JSON.stringify({state:'waiting'}));
    else res.writeHead(502).end(JSON.stringify({error:req.url === '/api/login'
      ? 'Nie udało się otworzyć logowania. Sprawdź połączenie i instalację Chromium (npm run setup:browser).'
      : 'Nie udało się odczytać danych z LIBRUS. Spróbuj ponownie.'}));
  }
});
server.listen(port,'127.0.0.1',() => console.log('LibrusPlus — ' + origin));

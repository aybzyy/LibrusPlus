import { createDiary } from './public/diary.js';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {newToken, sessionStore} from './session-store.js';
import { chromium, request as apiRequest } from 'playwright';

const port = Number(process.env.PORT || 4317);
const origin = 'http://127.0.0.1:' + port;
const gateway = 'https://synergia.librus.pl/gateway/api/2.0/';
const assets = new Map([
  ['/icon.svg',['icon.svg','image/svg+xml']], ['/LibrusPlus.apk',['LibrusPlus.apk','application/vnd.android.package-archive']], ['/diary.js',['diary.js','text/javascript']], ['/', ['index.html', 'text/html']], ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']]
]);
const directory = join(homedir(),'.librusplus','sessions');
const clients = new Map();
let queue = Promise.resolve();
class LoginRequired extends Error {}

function createClient(store) {
  let browser, context, page, restored, lastSave = '';
  let synchronize = createDiary();
  let messagesReady = false;

  async function begin() {
    await restored?.dispose();
    restored = undefined;
    if (!browser) {
      const instance = await chromium.launch({headless:false});
      browser = instance;
      instance.on('disconnected',() => {
        if (browser === instance) { browser = context = page = undefined; }
      });
      context = await browser.newContext();
    }
    if (!page || page.isClosed()) page = await context.newPage();
    await page.goto('https://synergia.librus.pl/loguj/portalRodzina',{waitUntil:'commit'});
    await page.bringToFront();
  }

  async function read(endpoint) {
    const transport = context?.request || restored;
    let address = gateway + endpoint;
    if (endpoint.startsWith('Inbox/')) {
      const [,kind,id] = endpoint.split('/');
      if (!messagesReady) {
        const init = await transport.get('https://synergia.librus.pl/wiadomosci3',{timeout:15000});
        try { messagesReady = init.ok(); } finally { await init.dispose(); }
      }
      address = 'https://wiadomosci.librus.pl/api/inbox/messages' +
        (kind === 'page' ? '?page=' + id + '&limit=30' : '/' + id);
    }
    const response = await transport.get(address,{timeout:15000,maxRedirects:0,headers:{'Content-Type':'application/json'}});
    try {
      if ([301,302,303,307,308,401,403].includes(response.status())) { messagesReady = false; throw new LoginRequired(); }
      if (!response.ok()) throw new Error();
      if (!response.headers()['content-type']?.includes('json')) throw new LoginRequired();
      return await response.json();
    } finally { await response.dispose(); }
  }

  return async function handle(path) {
    if (path === '/api/logout') {
      await store.clear();
      await browser?.close();
      await restored?.dispose();
      return {state:'offline'};
    }
    if (path === '/api/login') { await begin(); return {state:'waiting'}; }
    if (!context && !restored) {
      const cookies = await store.load();
      if (!cookies) return {state:'offline'};
      restored = await apiRequest.newContext({storageState:{cookies,origins:[]}});
    }
    try {
      if (path.startsWith('/api/detail/')) {
        try { return await read(path.slice('/api/detail/'.length)); }
        catch { throw new Error('Dane wpisu są niedostępne.'); }
      }
      const result = await synchronize(read);
      const state = await (context || restored).storageState();
      const cookies = state.cookies.filter(c => {
        const domain = c.domain.replace(/^\./,'');
        return domain === 'librus.pl' || domain === 'synergia.librus.pl' || domain === 'wiadomosci.librus.pl';
      });
      const snapshot = JSON.stringify(cookies);
      if (snapshot !== lastSave) {
        await store.save(cookies);
        lastSave = snapshot;
      }
      return result;
    } catch (e) {
      if (!(e instanceof LoginRequired) && e.message !== 'LOGIN') throw e;
      await store.clear();
      await restored?.dispose();
      restored = undefined;
      lastSave = '';
      synchronize = createDiary();
      return {state:context ? 'waiting' : 'offline'};
    }
  };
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
  const detail = /^\/api\/detail\/(?:Grades\/Comments\/\d{1,15}|Inbox\/(?:page\/[1-9]\d{0,4}|message\/[a-zA-Z0-9_-]{1,100}))$/.test(req.url);
  if (!detail && !['/api/login','/api/logout','/api/feed'].includes(req.url)) { res.writeHead(404).end(); return; }
  if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-panel'] !== '1') {
    res.writeHead(403).end(); return;
  }
  res.setHeader('Content-Type','application/json');
  const cookie = (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => /^lp_session=[a-f0-9]{64}$/.test(c));
  let token = cookie?.slice('lp_session='.length);
  const flags = '; Path=/api/; HttpOnly; SameSite=Strict';
  if (!token && req.url !== '/api/login') { res.end(JSON.stringify({state:'offline'})); return; }
  if (!token) {
    token = newToken();
    res.setHeader('Set-Cookie','lp_session=' + token + '; Max-Age=2592000' + flags);
  }
  const job = queue.then(async () => {
    const handle = clients.get(token) || createClient(sessionStore(directory,token));
    const result = await handle(req.url);
    if (result.state === 'offline') clients.delete(token);
    else clients.set(token,handle);
    if (req.url === '/api/logout') res.setHeader('Set-Cookie','lp_session=; Max-Age=0' + flags);
    return result;
  });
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

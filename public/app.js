import {createDiary, weightedMean} from './diary.js';
const mobile = typeof window.Phone !== 'undefined';
const hosted = location.origin === 'https://aybzyy.github.io';
const localOrigin = 'http://127.0.0.1:4317';
let connection, bridge, activeRequest;
function clearConnection() {
  bridge?.close();
  bridge = null;
  if (activeRequest) activeRequest.reject(new Error('Połączenie z komputerem zostało zamknięte.'));
}
window.addEventListener('message', event => {
  if (!hosted || event.origin !== localOrigin || event.source !== connection ||
      event.data !== 'librusplus-connect' || !event.ports[0]) return;
  clearConnection();
  bridge = event.ports[0];
  bridge.onmessage = ({data:reply}) => {
    if (reply.id !== activeRequest?.id) return;
    if (reply.error) activeRequest.reject(new Error(reply.error));
    else activeRequest.resolve(reply.result);
  };
  action('feed');
});
function hostedRequest(path) {
  if (!bridge || connection?.closed) {
    clearConnection();
    if (path === 'login') {
      connection = window.open(localOrigin + '/#connect','librusplus-connect','width=560,height=520');
      if (!connection) throw new Error('Zezwól na otwieranie okna połączenia i spróbuj ponownie.');
      return {state:'connecting'};
    }
    return {state:'offline'};
  }
  return new Promise((resolve,reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => {
      clearConnection();
      connection = null;
    },45000);
    function finish(callback,value) {
      clearTimeout(timeout);
      activeRequest = null;
      callback(value);
    }
    activeRequest = {id,resolve:v => finish(resolve,v),reject:e => finish(reject,e)};
    bridge.postMessage({id,path});
  });
}
let mobileSync = createDiary(), sequence = 0;
const pending = new Map();
window.phoneResult = (id, result, error) => {
  const request = pending.get(id);
  if (!request) return;
  pending.delete(id);
  if (error) request.reject(new Error(error));
  else request.resolve(result);
};
function mobileRead(endpoint) {
  return new Promise((resolve,reject) => {
    pending.set(++sequence,{resolve,reject});
    Phone.read(sequence,endpoint);
  });
}
async function request(path) {
  if (hosted) return hostedRequest(path);
  if (mobile) {
    if (path === 'login') { Phone.login(); return {state:'waiting'}; }
    if (path === 'logout') { Phone.logout(); mobileSync = createDiary(); return {state:'offline'}; }
    if (!Phone.started()) return {state:'offline'};
    try { return await mobileSync(mobileRead); }
    catch (e) { if (e.message === 'LOGIN') return {state:'waiting'}; throw e; }
  }
  const res = await fetch('/api/' + path,{method:'POST',headers:{'X-Panel':'1'}});
  const result = await res.json();
  if (!res.ok) throw new Error(result.error);
  return result;
}
const el = id => document.getElementById(id);
let data = {state:'offline'}, filter = 'all', busy = false, timer;
const clock = new Intl.DateTimeFormat('pl-PL',{hour:'2-digit',minute:'2-digit'});
el('today').textContent = new Intl.DateTimeFormat('pl-PL',{weekday:'long',day:'numeric',month:'long'}).format(new Date());

function list(target, items, empty) {
  target.replaceChildren();
  if (!items.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = empty;
    target.append(p);
  }
  for (const item of items) {
    const row = document.createElement('div'), badge = document.createElement('span');
    const text = document.createElement('div'), title = document.createElement('strong'), date = document.createElement('small');
    row.className = 'row';
    badge.className = 'mark';
    badge.textContent = item.type === 'grade' ? item.value : '§';
    title.textContent = item.title;
    date.textContent = [item.type === 'grade' ? item.category || 'Ocena' : 'Ogłoszenie',item.type === 'grade' && item.counts ? 'waga ' + item.weight : '',item.date].filter(Boolean).join(' · ');
    text.append(title,date);
    row.append(badge,text);
    target.append(row);
  }
}

function render() {
  const online = data.state === 'online';
  el('heading').textContent = online && data.name ? 'Cześć, ' + data.name + '!' : 'Pulpit ucznia';
  el('login').hidden = online;
  el('login').textContent = hosted && (!bridge || connection?.closed) ? 'Połącz z komputerem' : data.state === 'waiting' ? 'Otwórz logowanie ponownie' : 'Zaloguj przez LIBRUS';
  el('refresh').hidden = !online;
  el('logout').hidden = data.state === 'offline';
  el('notify').hidden = !online || (mobile ? Phone.backgroundEnabled() : !('Notification' in window) || Notification.permission !== 'default');
  const empty = online ? 'Brak wpisów w tym widoku.' : 'Po zalogowaniu zobaczysz tutaj wpisy z dziennika.';
  const grades = (data.items || []).filter(i => i.type === 'grade');
  const gradeView = filter === 'grade';
  el('filters').hidden = el('summary').hidden = !gradeView || !online;
  let visible = gradeView ? grades : (data.items || []).filter(i => filter === 'all' || i.type === filter);
  if (gradeView) {
    for (const [id,label] of [['subject','Wszystkie przedmioty'],['category','Wszystkie kategorie'],['semester','Cały rok']]) {
      const select = el(id), before = select.value;
      const values = new Map(visible.filter(g => g[id]).map(g => [g[id],id === 'subject' ? g.title : g[id]]));
      select.replaceChildren(new Option(label,''));
      for (const [value,name] of [...values].sort((a,b) => a[1].localeCompare(b[1],'pl'))) select.add(new Option(name,value));
      select.value = values.has(before) ? before : '';
      if (select.value) visible = visible.filter(g => g[id] === select.value);
    }
    const groups = new Map();
    for (const g of visible) {
      if (!groups.has(g.subject)) groups.set(g.subject,[]);
      groups.get(g.subject).push(g);
    }
    el('means').replaceChildren();
    for (const group of groups.values()) {
      const mean = weightedMean(group), p = document.createElement('p');
      p.textContent = group[0].title + ' · ' + (mean.count ? mean.value.toLocaleString('pl',{minimumFractionDigits:2,maximumFractionDigits:2}) + ' (' + mean.count + ' ocen)' : 'brak ocen do średniej');
      el('means').append(p);
    }
  }
  list(el('feed'),visible,empty);
  list(el('alerts'),data.alerts || [],online ? 'Nowe oceny i ogłoszenia pojawią się tu po odświeżeniu.' : 'Połącz konto, aby śledzić nowe wpisy.');
}

async function action(path) {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  for (const id of ['refresh','login','logout']) el(id).disabled = true;
  el('status').textContent = path === 'login' ? 'Otwieranie LIBRUS…' : 'Sprawdzanie połączenia…';
  try {
    const result = await request(path);
    const old = data;
    data = result;
    render();
    if (result.state === 'online') {
      el('status').textContent = 'Synchronizacja o ' + clock.format(result.updated) + ' · ' + el('interval').selectedOptions[0].textContent + '.' +
        (result.noticesAvailable ? '' : ' Ogłoszenia są chwilowo niedostępne.');
      const keys = new Set((old.alerts || []).map(a => a.key));
      const count = result.alerts.filter(a => !keys.has(a.key)).length;
      if (count && old.account === result.account && window.Notification?.permission === 'granted') {
        try { new Notification('LibrusPlus',{body:'Nowe aktualizacje w dzienniku: ' + count,tag:'librusplus'}); } catch {}
      }
    } else {
      el('status').textContent = result.state === 'connecting' ? 'Potwierdź połączenie w lokalnym oknie. Jeśli się nie otwiera, rozwiń instrukcję powyżej.' : result.state === 'waiting' ? 'Dokończ logowanie w oknie LIBRUS i pozostaw je otwarte. Panel pobierze dane automatycznie.' : 'Konto rozłączone';
    }
  } catch (e) {
    el('status').textContent = e.message || 'Błąd połączenia z lokalnym serwerem.';
  } finally {
    busy = false;
    for (const id of ['refresh','login','logout']) el(id).disabled = false;
    timer = setTimeout(() => action('feed'),data.state === 'waiting' ? 8000 : Number(el('interval').value)*1000);
  }
}
el('refresh').onclick = () => action('feed');
el('login').onclick = () => action('login');
el('logout').onclick = () => action('logout');
el('notify').onclick = async () => {
  if (mobile) { Phone.enableBackground(); return; }
  const result = await Notification.requestPermission();
  render();
  el('status').textContent = result === 'granted' ? 'Powiadomienia systemowe włączone.' : 'Włącz powiadomienia w ustawieniach przeglądarki.';
};
for (const tab of document.querySelectorAll('[data-filter]')) tab.onclick = () => {
  filter = tab.dataset.filter;
  for (const other of document.querySelectorAll('[data-filter]')) other.setAttribute('aria-pressed',String(other === tab));
  render();
};
if (location.origin === localOrigin && location.hash === '#connect') {
  document.title = 'Połączenie · LibrusPlus';
  el('heading').textContent = 'Połącz panel';
  el('subtitle').textContent = 'Udostępnij oceny i ogłoszenia otwartej karcie LibrusPlus w domenie aybzyy.github.io.';
  document.querySelector('.columns').hidden = true;
  el('login').textContent = 'Zezwól na połączenie';
  el('status').textContent = 'Pozostaw to okno otwarte podczas korzystania z publicznej strony.';
  el('login').disabled = !window.opener;
  el('login').onclick = () => {
    const channel = new MessageChannel();
    channel.port1.onmessage = async ({data}) => {
      if (!data || !['feed','login','logout'].includes(data.path)) return;
      try {
        channel.port1.postMessage({id:data.id,result:await request(data.path)});
      } catch (e) {
        channel.port1.postMessage({id:data.id,error:e.message});
      }
    };
    window.opener.postMessage('librusplus-connect','https://aybzyy.github.io',[channel.port2]);
    el('login').disabled = true;
    el('status').textContent = 'Wróć do publicznej strony i wybierz „Zaloguj przez LIBRUS”.';
  };
} else {
  for (const id of ['subject','category','semester']) el(id).onchange = render;
  el('interval').value = ['30','60','300'].includes(localStorage.interval) ? localStorage.interval : '60';
  el('interval').onchange = () => { localStorage.interval = el('interval').value; action('feed'); };
  el('setup').hidden = !hosted;
  el('apk').hidden = mobile;
  window.refreshDiary = () => action('feed');
  window.addEventListener('online',window.refreshDiary);
  document.addEventListener('visibilitychange',() => { if (!document.hidden) action('feed'); });
  render();
  action('feed');
}

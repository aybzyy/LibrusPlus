import {createDiary, inboxItems, weightedMean} from './diary.js';
const mobile = typeof window.Phone !== 'undefined';
const hosted = location.origin === 'https://aybzyy.github.io';
const localOrigin = 'http://127.0.0.1:4317';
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
  if (hosted) {
    if (path === 'login') location.assign(localOrigin);
    return {state:'offline'};
  }
  if (mobile) {
    if (path === 'login') { Phone.login(); return {state:'waiting'}; }
    if (path === 'logout') { Phone.logout(); mobileSync = createDiary(); return {state:'offline'}; }
    if (!Phone.started()) return {state:'offline'};
    try { return await mobileSync(mobileRead); }
    catch (e) {
      if (e.message === 'LOGIN' || e.message === 'NO_SESSION') return {state:'reauth',reason:e.message};
      if (e.message === 'ACCESS_DENIED') return {state:'restricted'};
      throw e;
    }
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

const labels = {grade:'Ocena',notice:'Ogłoszenie',attendance:'Frekwencja',message:'Wiadomość'};
let page = 1, older = [], reachedEnd = false;
function details(endpoint) {
  return mobile ? mobileRead(endpoint) : request('detail/'+endpoint);
}
function plain(content) {
  // Template content stays inert, including images and embedded frames.
  const template = document.createElement('template');
  template.innerHTML = String(content || '').replace(/<br\s*\/?>|<\/(p|div)>/gi,'\n');
  template.content.querySelectorAll('script,style').forEach(node => node.remove());
  return template.content.textContent.trim();
}
function decode(value) {
  if (!value) return '';
  try { return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value),c => c.charCodeAt(0))); }
  catch { return value; }
}
let opened = 0;
async function showItem(item) {
  const ticket = ++opened;
  const dialog = el('detail');
  el('detailTitle').textContent = item.type === 'grade' ? item.title + ' · ' + item.value : item.title;
  el('fields').replaceChildren();
  const fields = [['Rodzaj',labels[item.type]],['Dodano',item.date],['Osoba',item.sender],['Kategoria',item.category],
    ['Waga',item.weight],['Semestr',item.semester],['Data oceny',item.gradeDate],['Od',item.start],['Do',item.end],
    ['Data lekcji',item.lessonDate],['Lekcja',item.lessonNo],['Przedmiot',item.subjectName],['Odczytano',item.readDate]];
  for (const [label,value] of fields) if (value != null && value !== '') {
    const term = document.createElement('dt'), definition = document.createElement('dd');
    term.textContent = label;
    definition.textContent = value;
    el('fields').append(term,definition);
  }
  el('body').textContent = 'Wczytywanie…';
  if (!dialog.open) dialog.showModal();
  let body = plain(item.body || decode(item.encoded));
  try {
    if (item.type === 'message') {
      const result = await details('Inbox/message/'+item.messageId);
      body = plain(decode(result.data?.Message || result.data?.message)) || body;
      const files = result.data?.attachments?.map(a => a.name).filter(Boolean);
      if (files?.length) body += '\n\nZałączniki: ' + files.join(', ');
    }
    for (const c of item.comments || []) {
      const text = c.text || (await details('Grades/Comments/'+c.id)).Comment?.Text;
      if (text) body += '\n' + plain(text);
    }
  } catch { body += '\nNie udało się pobrać wszystkich szczegółów.'; }
  if (ticket === opened) el('body').textContent = body.trim() || 'Brak dodatkowego opisu w dzienniku.';
}
el('detail').onclose = () => { opened++; };
el('older').onclick = async () => {
  const account = data.account;
  el('older').disabled = true;
  try {
    const result = await details('Inbox/page/'+(page+1));
    if (!Array.isArray(result.data)) throw new Error();
    if (data.account !== account) return;
    older.push(...inboxItems(result.data));
    page++;
    reachedEnd = result.data.length < 30;
    render();
  } catch { el('status').textContent = 'Nie udało się pobrać starszych wiadomości.'; }
  finally { el('older').disabled = false; }
};

function list(target, items, empty) {
  target.replaceChildren();
  if (!items.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = empty;
    target.append(p);
  }
  let day;
  for (const item of items) {
    const itemDay = (item.date || '').slice(0,10);
    if (filter === 'all' && itemDay !== day && target === el('feed')) {
      const group = document.createElement('h3');
      group.className = 'day';
      const parsed = new Date(itemDay+'T12:00:00');
      group.textContent = Number.isFinite(parsed.getTime()) ? parsed.toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long'}) : 'Bez daty';
      target.append(group);
      day = itemDay;
    }
    const row = document.createElement('button'), badge = document.createElement('span');
    const text = document.createElement('div'), title = document.createElement('strong'), date = document.createElement('small');
    row.className = 'row kind-' + item.type;
    row.onclick = () => showItem(item);
    badge.className = 'mark';
    badge.textContent = item.type === 'grade' ? item.value : ({notice:'§',message:'✉',attendance:'•'}[item.type]);
    title.textContent = item.title;
    date.textContent = [item.type === 'grade' ? item.category : item.sender || item.subjectName,item.type === 'grade' && item.counts ? 'waga ' + item.weight : '',item.date].filter(Boolean).join(' · ');
    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent = labels[item.type];
    text.append(kind,title,date);
    row.append(badge,text);
    target.append(row);
  }
}

function render() {
  const online = data.state === 'online';
  const current = document.querySelector('[data-filter="'+filter+'"]');
  el('heading').textContent = filter === 'all' ? (online && data.name ? 'Cześć, '+data.name+'!' : 'Pulpit ucznia') : current.textContent;
  document.title = current.textContent + ' · LibrusPlus';
  el('subtitle').textContent = {all:'Oceny, wiadomości i ogłoszenia w jednym dzienniku.',grade:'Oceny według przedmiotu, kategorii i semestru.',message:'Odebrane wiadomości z dziennika.',notice:'Komunikaty opublikowane przez szkołę.',attendance:'Obecności i nieobecności na lekcjach.',alerts:'Nowe i zmienione wpisy od pierwszej synchronizacji.',settings:'Zarządzaj kontem i częstotliwością odświeżania.'}[filter];
  el('composePanel').hidden = filter !== 'message';
  el('activity').hidden = ['alerts','settings'].includes(filter);
  el('settings').hidden = filter !== 'settings';
  el('notifications').hidden = filter !== 'alerts';
  el('activityTitle').textContent = {all:'Najnowsze wpisy',grade:'Twoje oceny',notice:'Tablica ogłoszeń',message:'Skrzynka odbiorcza',attendance:'Rejestr frekwencji'}[filter] || '';
  el('login').hidden = online;
  el('login').textContent = hosted ? 'Otwórz mój dziennik' : data.state === 'reauth' ? 'Zaloguj ponownie' : data.state === 'waiting' ? 'Otwórz logowanie ponownie' : 'Zaloguj przez LIBRUS';
  el('refresh').hidden = !online && data.state !== 'restricted';
  el('reauth').hidden = !mobile || !online;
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
  el('attendanceStats').hidden = !online || filter !== 'attendance';
  if (filter === 'attendance') {
    const counts = new Map();
    for (const i of visible) counts.set(i.title,(counts.get(i.title) || 0)+1);
    const present = visible.filter(i => i.presence === true).length;
    const complete = present && visible.every(i => i.presence !== null);
    const percent = complete ? 'Obecność wśród zarejestrowanych wpisów: ' + (100*present/visible.length).toLocaleString('pl',{maximumFractionDigits:1}) + '%. ' : '';
    el('attendanceStats').textContent = percent + [...counts].map(([name,n]) => name+' · '+n).join('  /  ');
  }
  const firstPageCount = (data.items || []).filter(i => i.type === 'message').length;
  el('older').hidden = filter !== 'message' || !online || firstPageCount < 30 || reachedEnd;
  if (filter === 'message') visible = [...new Map([...older,...visible].map(i => [i.id,i])).values()].sort((a,b) => b.date.localeCompare(a.date));
  const unavailable = online && ((filter === 'message' && !data.inboxAvailable) || (filter === 'attendance' && !data.attendanceAvailable));
  list(el('feed'),filter === 'all' ? visible.slice(0,12) : visible,unavailable ? 'Ta część dziennika jest obecnie niedostępna.' : empty);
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
    if (old.account !== result.account || result.state !== 'online') {
      older = []; page = 1; reachedEnd = false;
      if (el('detail').open) el('detail').close();
      el('body').textContent = ''; el('fields').replaceChildren(); el('detailTitle').textContent = '';
    }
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
      el('status').textContent = hosted ? 'Na komputerze otwórz swój lokalny dziennik. Na Androidzie pobierz APK.' : result.state === 'restricted' ? 'LIBRUS odmówił dostępu do danych konta (403). Zapis sesji zachowano.' : result.state === 'reauth' ? (result.reason === 'NO_SESSION' ? 'Na urządzeniu brakuje zapisanej sesji LIBRUS.' : 'Serwer LIBRUS wymaga ponownego logowania.') : result.state === 'waiting' ? 'Dokończ logowanie w oknie LIBRUS i pozostaw je otwarte. Panel pobierze dane automatycznie.' : 'Konto rozłączone';
    }
  } catch (e) {
    el('status').textContent = e.message || 'Błąd połączenia z lokalnym serwerem.';
  } finally {
    busy = false;
    for (const id of ['refresh','login','logout']) el(id).disabled = false;
    if (!['restricted','reauth'].includes(data.state)) timer = setTimeout(() => action('feed'),data.state === 'waiting' ? 8000 : Number(el('interval').value)*1000);
  }
}
if (mobile) el('compose').onclick = event => {
  event.preventDefault();
  Phone.openMailbox();
};
el('refresh').onclick = () => action('feed');
el('reauth').onclick = () => action('login');
el('login').onclick = () => action('login');
el('logout').onclick = () => action('logout');
el('notify').onclick = async () => {
  if (mobile) { Phone.enableBackground(); return; }
  const result = await Notification.requestPermission();
  render();
  el('status').textContent = result === 'granted' ? 'Powiadomienia systemowe włączone.' : 'Włącz powiadomienia w ustawieniach przeglądarki.';
};
const navigation = [...document.querySelectorAll('[data-filter]')];
function navigate() {
  const selected = navigation.find(tab => tab.dataset.filter === location.hash.slice(1)) || navigation[0];
  filter = selected.dataset.filter;
  for (const tab of navigation) {
    if (tab === selected) tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
  }
  if (el('detail').open) el('detail').close();
  render();
}
for (const tab of navigation) tab.onclick = () => {
  if (tab.dataset.filter !== filter) {
    history.pushState(null,'','#'+tab.dataset.filter);
    navigate();
  }
};
window.addEventListener('popstate',navigate);
window.addEventListener('hashchange',navigate);
for (const id of ['subject','category','semester']) el(id).onchange = render;
el('interval').value = ['30','60','300'].includes(localStorage.interval) ? localStorage.interval : '60';
el('interval').onchange = () => { localStorage.interval = el('interval').value; action('feed'); };
el('setup').hidden = !hosted;
el('apk').hidden = mobile;
window.refreshDiary = () => action('feed');
window.addEventListener('online',window.refreshDiary);
document.addEventListener('visibilitychange',() => { if (!document.hidden) action('feed'); });
navigate();
action('feed');

// End-trip tests. Run: node --test
// Drives the real index.html in headless Edge/Chrome, with Firebase swapped for an
// in-memory database (kept in localStorage so that reloads can be tested).
// No npm packages. Needs Node 22+ and Edge or Chrome (or set BROWSER=/path/to/it).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const FAKE_FIREBASE = `
const DB='fakedb', load=()=>JSON.parse(localStorage.getItem(DB)||'{}'), listeners=new Set();
let n=0;
const join=(a,p)=>(typeof a==='string'?[a,...p]:p).join('/');
const collection=(a,...p)=>join(a,p);
const doc=(a,...p)=>p.length||typeof a!=='string'?join(a,p):a+'/auto'+Date.now()+(n++);
const isDoc=path=>path.split('/').length%2===0;
const snapDoc=(path,all)=>({id:path.split('/').pop(),exists:()=>path in all,data:()=>structuredClone(all[path]),metadata:{}});
const snapCol=path=>{const all=load(),docs=Object.keys(all).filter(k=>k.startsWith(path+'/')&&k.split('/').length===path.split('/').length+1).map(k=>snapDoc(k,all));
  return{docs,size:docs.length,empty:!docs.length,forEach:f=>docs.forEach(f),docChanges:()=>[],metadata:{}}};
const emit=l=>l.cb(isDoc(l.path)?snapDoc(l.path,load()):snapCol(l.path));
const save=all=>{localStorage.setItem(DB,JSON.stringify(all));listeners.forEach(l=>setTimeout(()=>emit(l),0))};
const put=(all,path,data,opts)=>{const out=opts&&opts.merge?{...all[path]}:{};
  for(const [k,v] of Object.entries(data)){if(v===undefined)throw new Error('Unsupported field value: undefined');out[k]=v&&v.__union?[...(out[k]||[]),...v.__union]:v}
  all[path]=out};
const setDoc=async(path,data,opts)=>{const all=load();put(all,path,data,opts);save(all)};
const addDoc=async(col,data)=>{const path=doc(col);await setDoc(path,data);return{id:path.split('/').pop()}};
const deleteDoc=async path=>{const all=load();delete all[path];save(all)};
const getDoc=async path=>snapDoc(path,load()), getDocs=async path=>snapCol(path);
const writeBatch=()=>{const q=[];return{set:(p,d,o)=>q.push([p,d,o]),delete:p=>q.push([p]),commit:async()=>{const all=load();q.forEach(([p,d,o])=>d?put(all,p,d,o):delete all[p]);save(all)}}};
const arrayUnion=(...items)=>({__union:items});
const onSnapshot=(path,cb)=>{const l={path,cb};listeners.add(l);setTimeout(()=>emit(l),0);return()=>listeners.delete(l)};
const initializeApp=()=>({}), getFirestore=()=>({}), getAuth=()=>({}), signInWithPopup=async()=>{}, signInWithRedirect=async()=>{}, getRedirectResult=async()=>null,
  GoogleAuthProvider=class{setCustomParameters(){}addScope(){}}, browserPopupRedirectResolver={}, signOut=async()=>{};
const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb({uid:'u1',email:'test@example.com',displayName:'Test'}),0);return()=>{}};
`;

const USER = 'users/u1';
const SEED = {
  [USER]: { currency: 'EUR', monthlyIncomes: {}, monthlyIncomeDates: {}, tripName: 'Lisbon', tripMembers: ['You', 'Alex', 'Sam'] },
  [`${USER}/tripExpenses/e1`]: { date: '2026-03-02', title: 'Flat', amount: 90, category: 'Accommodation', paidBy: 'You', splitAmong: ['You', 'Alex', 'Sam'], note: '', createdAt: 1 },
  [`${USER}/tripExpenses/e2`]: { date: '2026-03-03', title: 'Dinner', amount: 30, category: 'Food & Dining', paidBy: 'Alex', splitAmong: ['You', 'Alex'], note: '', createdAt: 2 },
  [`${USER}/tripExpenses/e3`]: { date: '2026-03-04', title: 'Tram', amount: 10.5, category: 'Transportation', paidBy: 'You', splitAmong: ['Sam'], note: '', createdAt: 3 },
};

let dir, browser, socket, send, pageUrl;

function buildPage() {
  let html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const imports = /import \{ initializeApp \}[^\n]*\n\s*import \{ getFirestore[^\n]*\n\s*import \{ getAuth[^\n]*\n/;
  assert.match(html, imports, 'Firebase import lines not found in index.html');
  html = html.replace(imports, () => FAKE_FIREBASE);
  html = html.replace('<script src="firebase-config.js"></script>',
    '<script>window.firebaseConfig={apiKey:"fake",projectId:"fake",authDomain:"x",appId:"x"};window.__errors=[];addEventListener("error",e=>__errors.push(e.message));window.confirm=()=>true</script>');
  return html;
}

const evaluate = async expression => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
};
const until = async (expression, what = expression) => {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression).catch(() => false)) return;
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('Timed out waiting for: ' + what);
};
const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const fill = (selector, value) => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
const text = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent.replace(/\\s+/g,' ').trim()`);
const shown = selector => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});return !!e&&e.getClientRects().length>0})()`);
const count = selector => evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
const stored = () => evaluate(`JSON.parse(localStorage.getItem('fakedb'))`);

/** Money tab > Budget > Trips & Splits. */
async function openTrips() {
  await until(`!!window.BudgetBridge && !!document.querySelector('#tripExpensesTableBody tr')`, 'app to load');
  await evaluate(`location.hash='money'`);
  await click('[data-mview=budget]');
  await click('.UnderlineNav-item[data-target=tab-trips]');
}
async function reload() {
  await send('Page.reload');
  await new Promise(r => setTimeout(r, 300));
  await openTrips();
}
async function endTrip(date = '2026-03-05') {
  await fill('#tripEndDate', date);
  await click('#endTripBtn');
}
const isEnded = () => until(`(JSON.parse(localStorage.getItem('fakedb'))['${USER}'].endedTrips||[]).length>0 && !document.querySelector('#newTripCard').hidden`, 'trip to end');

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'trips-test-'));
  writeFileSync(join(dir, 'app.html'), buildPage());
  pageUrl = pathToFileURL(join(dir, 'app.html')).href;
  const exe = [process.env.BROWSER,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
  assert.ok(exe, 'No Edge or Chrome found; set BROWSER=/path/to/browser');
  browser = spawn(exe, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`,
    '--no-first-run', '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(dir, 'profile', 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await new Promise(r => setTimeout(r, 100));
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, no) => { socket.onopen = ok; socket.onerror = no; });
  let id = 0; const waiting = new Map();
  socket.onmessage = m => { const d = JSON.parse(m.data); const w = waiting.get(d.id); if (w) { waiting.delete(d.id); d.error ? w.no(new Error(d.error.message)) : w.ok(d.result); } };
  send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); socket.send(JSON.stringify({ id, method, params })); });
});

after(async () => {
  await send?.('Browser.close').catch(() => {});
  socket?.close();
  browser?.kill();
  await new Promise(r => setTimeout(r, 500));
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* browser may still hold a file */ }
});

beforeEach(async () => {
  await send('Page.navigate', { url: pageUrl });
  await new Promise(r => setTimeout(r, 300));
  await until(`!!window.BudgetBridge`);
  await evaluate(`localStorage.clear();localStorage.setItem('fakedb',${JSON.stringify(JSON.stringify(SEED))})`);
  await reload();
});

test('ending a trip records the chosen day, closes it, and survives a reload', async () => {
  assert.equal(await shown('#tripActiveArea'), true);
  // the end date starts on the day being viewed, and follows it
  await evaluate(`window.BudgetBridge.setSelectedDate('2026-03-06')`);
  await until(`document.querySelector('#tripEndDate').value==='2026-03-06'`, 'end date to follow the viewed day');

  await endTrip('2026-03-05');
  await isEnded();
  const user = (await stored())[USER];
  assert.equal(user.tripActive, false);
  assert.equal(user.endedTrips.length, 1);
  assert.equal(user.endedTrips[0].endDate, '2026-03-05');
  assert.equal(user.endedTrips[0].name, 'Lisbon');
  assert.deepEqual(user.endedTrips[0].expenseIds.sort(), ['e1', 'e2', 'e3']);

  await reload();
  assert.equal(await shown('#tripActiveArea'), false);
  assert.equal(await count('.ended-trip-card'), 1);
  assert.match(await text('.ended-trip-card'), /Lisbon/);
  assert.match(await text('.ended-trip-card'), /130\.50/);
});

test('an ended trip is not shown as active in any month and accepts nothing new', async () => {
  await endTrip();
  await isEnded();
  for (const day of ['2026-03-20', '2026-04-15', '2027-01-10']) {
    await evaluate(`window.BudgetBridge.setSelectedDate('${day}')`);
    assert.equal(await shown('#tripActiveArea'), false, `active trip visible on ${day}`);
    assert.equal(await shown('#addTripExpenseForm'), false);
  }
  // the hidden active view holds none of the ended trip's figures
  assert.doesNotMatch(await text('#tripExpensesTableBody'), /Flat|Dinner|Tram/);
  assert.match(await text('#tripTotalCostDisplay'), /0\.00/);
  // even a direct submit (another tab, stale screen) is refused
  await fill('#tripExpTitle', 'Late taxi');
  await fill('#tripExpAmount', '12');
  await evaluate(`document.querySelector('#addTripExpenseForm').requestSubmit()`);
  await new Promise(r => setTimeout(r, 300));
  assert.equal(Object.keys(await stored()).filter(k => k.includes('/tripExpenses/')).length, 3);
});

test('a trip cannot end before its latest expense', async () => {
  await endTrip('2026-03-03');
  await new Promise(r => setTimeout(r, 300));
  assert.equal((await stored())[USER].endedTrips, undefined);
  assert.equal(await shown('#tripActiveArea'), true);
});

test('a new trip can start after one ends, without the old expenses', async () => {
  assert.equal(await shown('#newTripCard'), false);
  await endTrip();
  await isEnded();
  await fill('#newTripName', 'Porto');
  await fill('#newTripMembers', 'You, Maria');
  await evaluate(`document.querySelector('#newTripForm').requestSubmit()`);
  await until(`!document.querySelector('#tripActiveArea').hidden`, 'new trip to open');
  assert.equal(await text('#tripTitleDisplay'), 'Porto');
  assert.match(await text('#tripExpensesTableBody'), /No trip expenses/);

  await fill('#tripExpTitle', 'Lunch');
  await fill('#tripExpAmount', '20');
  await evaluate(`document.querySelector('#addTripExpenseForm').requestSubmit()`);
  await until(`document.querySelector('#tripExpensesTableBody').textContent.includes('Lunch')`);
  assert.match(await text('#tripTotalCostDisplay'), /20\.00/);

  await reload();
  assert.equal(await text('#tripTitleDisplay'), 'Porto');
  assert.doesNotMatch(await text('#tripExpensesTableBody'), /Flat/);
  assert.equal(await count('.ended-trip-card'), 1);
  assert.match(await text('.ended-trip-card'), /130\.50/);
});

test('the dashboard shows the expenses, the total and what each member paid', async () => {
  await endTrip();
  await isEnded();
  assert.equal(await shown('#endedTripDashboard'), false);
  await click('.ended-trip-card');
  assert.equal(await shown('#endedTripDashboard'), true);
  assert.equal(await count('#endedTripExpenses tr'), 3);
  assert.match(await text('#endedTripTotal'), /130\.50/);
  const paid = member => text(`#endedTripMembers [data-member="${member}"] [data-paid]`);
  assert.match(await paid('You'), /100\.50/);
  assert.match(await paid('Alex'), /30\.00/);
  assert.match(await paid('Sam'), /0\.00/);
  // shares and transfers come from the existing split calculation
  assert.match(await text('#endedTripMembers [data-member="Sam"]'), /40\.50/);
  assert.match(await text('#endedTripSettlements'), /Sam\s*owes/);
  await click('#endedTripBack');
  assert.equal(await shown('#endedTripDashboard'), false);
  assert.deepEqual(await evaluate('window.__errors'), []);
});

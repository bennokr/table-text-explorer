// Smoke test in real Safari. Playwright's WebKit build is not Safari: it passed a Pyodide/scipy load that
// Safari 27.2 failed. This drives the installed Safari through safaridriver (W3C WebDriver, no dependencies).
//
// One-time setup: Safari > Settings > Advanced > "Show features for web developers", then Develop >
// "Allow Remote Automation" (or `sudo safaridriver --enable`). Run `npm run build` first; the built app is served
// with `vite preview`. Safari opens a window of its own and the page stays on this machine.
import { spawn } from 'node:child_process';

const driverPort = 4455;
const appPort = 4176;
const driverUrl = `http://127.0.0.1:${driverPort}`;
const appUrl = `http://127.0.0.1:${appPort}/`;

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function start(command, args) {
  const child = spawn(command, args, { stdio: 'ignore' });
  child.on('error', error => { console.error(`Could not start ${command}: ${error.message}`); process.exit(1); });
  return child;
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const reachable = await fetch(url).then(() => true, () => false);
    if (reachable) { return; }
    await sleep(200);
  }
  throw new Error(`Nothing answered at ${url}`);
}

async function webdriver(method, path, body) {
  const response = await fetch(`${driverUrl}${path}`, { method, body: body && JSON.stringify(body),
    headers: { 'content-type': 'application/json' } });
  const { value } = await response.json();
  if (!response.ok) { throw new Error(`${method} ${path}: ${value.message}`); }
  return value;
}

// Runs inside Safari. It uses the page's own buttons and file input, like a person would.
async function inSafari() {
  const errors = [];
  addEventListener('error', event => errors.push(event.message));
  addEventListener('unhandledrejection', event => errors.push(String(event.reason?.message ?? event.reason)));
  const waitUntil = async (condition, seconds) => {
    for (let waited = 0; waited < seconds * 5 && !condition(); waited += 1) { await new Promise(resolve => setTimeout(resolve, 200)); }
  };
  await waitUntil(() => window.explorer, 20);
  const rows = Array.from({ length: 24 }, (_, id) => ({ id, x: (id % 7) ** 2, group: id < 12 ? 'camera' : 'battery',
    text: id < 12 ? `Camera maakt scherpe foto's met mooie kleuren ${id}` : `Battery lasts all day with quick charging ${id}` }));
  const transfer = new DataTransfer();
  transfer.items.add(new File([JSON.stringify(rows)], 'synthetic.json', { type: 'application/json' }));
  const input = document.querySelector('#file');
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await waitUntil(() => window.explorer.snapshot().rows === rows.length, 60);
  const runtimes = () => [...document.querySelectorAll('.runtime-component')].map(item => item.title).join(' | ');
  await waitUntil(() => runtimes().includes('scikit-learn: loaded'), 120);
  const press = label => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === label).click();
  const cardsBefore = document.querySelectorAll('.view-card').length;
  press('New clustering');
  await waitUntil(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Make clustering'), 10);
  press('Make clustering');
  await waitUntil(() => document.querySelectorAll('.view-card').length > cardsBefore || document.querySelector('#status').className === 'error', 120);
  const status = document.querySelector('#status');
  return { rows: window.explorer.snapshot().rows, runtimes: runtimes(), cardsBefore,
    cardsAfter: document.querySelectorAll('.view-card').length, statusClass: status.className,
    status: status.textContent.slice(0, 300), errors };
}

function importProblems(result) {
  const found = [];
  if (result.fatal) { found.push(`script failed: ${result.fatal}`); }
  if (result.rows !== 24) { found.push(`expected 24 imported rows, saw ${result.rows}`); }
  if (result.errors?.length) { found.push(`page errors: ${result.errors.join(' | ')}`); }
  return found;
}

function analysisProblems(result) {
  const found = [];
  if (!result.runtimes?.includes('Python: loaded') || !result.runtimes.includes('scikit-learn: loaded')) {
    found.push(`runtimes not loaded: ${result.runtimes}`);
  }
  if (result.statusClass === 'error') { found.push(`status shows an error: ${result.status}`); }
  if (result.cardsAfter <= result.cardsBefore) { found.push('clustering did not add a chart'); }
  return found;
}

const problems = result => [...importProblems(result), ...analysisProblems(result)];

async function runInSafari() {
  const session = await webdriver('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } });
  const base = `/session/${session.sessionId}`;
  try {
    console.log(`Safari ${session.capabilities.browserVersion}`);
    await webdriver('POST', `${base}/timeouts`, { script: 300000 });
    await webdriver('POST', `${base}/url`, { url: appUrl });
    const script = `const done = arguments[arguments.length - 1];
      (${inSafari.toString()})().then(done, error => done({ fatal: String(error) }));`;
    return await webdriver('POST', `${base}/execute/async`, { script, args: [] });
  } finally {
    await webdriver('DELETE', base).catch(() => null);
  }
}

const children = [start('safaridriver', ['-p', String(driverPort)]),
  start('node', ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(appPort), '--strictPort'])];
let failures;
try {
  await waitForServer(`${driverUrl}/status`);
  await waitForServer(appUrl);
  const result = await runInSafari();
  console.log(JSON.stringify(result, null, 2));
  failures = problems(result);
} catch (error) {
  failures = [error.message];
} finally {
  children.forEach(child => child.kill());
}
if (failures.length) {
  console.error(`Safari smoke test FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('Safari smoke test passed.');

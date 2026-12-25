// Starts Weifang3D.exe on Windows with the internet blocked and checks the model inside its window.
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const exe = resolve(process.argv[2]), wait = ms => new Promise(r => setTimeout(r, ms)), bad = [], lines = [];
const say = t => { console.log(t); lines.push(t.replace(/%/g, '%25').replace(/\s+/g, ' ')); }, check = (ok, t) => { say((ok ? 'ok: ' : 'FAILED: ') + t); if (!ok) bad.push(t); };
const ps = c => execFileSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8' }).trim();
const until = async (f, s) => { for (const end = Date.now() + s * 1000; Date.now() < end; await wait(500)) { const v = await f().catch(() => null); if (v) return v; } return null; };
const gone = p => new Promise(r => { if (p.exitCode !== null) r(true); p.once('exit', () => r(true)); setTimeout(() => r(false), 15000); });

const args = '--remote-debugging-port=9222 --remote-allow-origins=* --enable-unsafe-swiftshader --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"';
process.on('uncaughtException', e => { console.log(`::error title=Windows test::${lines.join('%0A')}%0Astopped: ${String(e.stack).replace(/\s+/g, ' ').slice(0, 700)}`); process.exit(1); });
const app = spawn(exe, [], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: args } });
const page = await until(async () => (await (await fetch('http://127.0.0.1:9222/json/list')).json()).find(p => p.type === 'page' && p.url.startsWith('http://127.0.0.1')), 60);
check(!!page, 'the window opened with the page in it');
if (page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl), calls = new Map(), hosts = {}, errors = []; let id = 0;
  await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  ws.onmessage = m => {
    const d = JSON.parse(m.data), p = d.params; if (d.id) { calls.get(d.id)?.(d.result ?? d.error); calls.delete(d.id); return; }
    if (d.method === 'Network.requestWillBeSent' && /^(http|ws)/.test(p.request.url)) { const h = new URL(p.request.url).hostname; hosts[h] = (hosts[h] || 0) + 1; }
    if (d.method === 'Network.responseReceived' && p.response.status >= 400) errors.push(p.response.status + ' ' + p.response.url);
    if (d.method === 'Network.loadingFailed' && !p.canceled) errors.push('failed: ' + p.errorText);
    if (d.method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && p.type === 'error') errors.push(p.args.map(a => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) => new Promise(r => { calls.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })).result?.value;
  await send('Network.enable'); await send('Runtime.enable'); await send('Page.enable'); await send('Page.reload'); await wait(1500);
  const t = Date.now(); check(await until(() => run('!!window.weifang?.ready'), 150), `the city finished loading (${((Date.now() - t) / 1000).toFixed(0)} s in software drawing)`);
  await wait(6000);
  check(Object.keys(hosts).join() === '127.0.0.1', `it works offline; requests went to ${JSON.stringify(hosts)}`);
  check(await run(`document.fonts.check('600 16px "Noto Serif SC"','潍坊') && [...document.fonts].some(f => f.family.includes('Alegreya') && f.status === 'loaded')`), 'the packed fonts are in use');
  check(!errors.length, 'no errors on the page' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ').replace(/\s+/g, ' ').slice(0, 600) : ''));
  say('graphics: ' + await run(`(() => { const g = weifang.R.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); })()`));
  const shot = await send('Page.captureScreenshot', { format: 'png' }); if (shot.data) writeFileSync('page.png', Buffer.from(shot.data, 'base64'));
  ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save("$PWD\\window.png")`);
  await run(`document.querySelector('#link').onclick()`); await wait(1000); const link = ps('Get-Clipboard');
  check(/^https:\/\/chrisouta\.github\.io\/3d_city\/#v-/.test(link), `"Copy a link" gives a public address (${link.slice(0, 60)})`);
  const size = () => run('[innerWidth, innerHeight, screen.width, screen.height].join()'), before = await size();
  await run('fullScreen()'); await wait(3000); const full = await size(); await run('fullScreen()'); await wait(3000); const after = await size(), [w, h, W, H] = full.split(',');
  check(w === W && h === H && after === before, `F11 fills the screen and goes back (${before} > ${full} > ${after})`);
  ws.close();
}
execFileSync('taskkill', ['/PID', String(app.pid)]); check(await gone(app), 'closing the window ends the program');

const alt = spawn(exe, ['-browser']);
const box = await until(async () => ps(`(Get-Process -Id ${alt.pid}).MainWindowTitle`), 20); check(box === 'Weifang in 3D', 'without WebView2 it opens the default browser and says so'); alt.kill();
if (bad.length) { try { say('log: ' + readFileSync(process.env.LOCALAPPDATA + '\\Weifang3D\\log.txt', 'utf8').slice(0, 600)); } catch { say('no log file'); } }
console.log(`::${bad.length ? 'error' : 'notice'} title=Windows test::${lines.join('%0A')}`);       // one message: GitHub shows only ten per step
process.exit(bad.length ? 1 : 0);

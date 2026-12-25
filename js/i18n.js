// Two languages. The page itself is written in Chinese, the default; English sits in data-en attributes and
// in tr('English', '中文') pairs in the code. ?lang=en opens the page in English; the button remembers a choice.
const KEY = 'weifang-lang', ask = new URLSearchParams(location.search).get('lang'), heard = [];
let kept = null; try { kept = localStorage.getItem(KEY); } catch { /* storage is off */ }
let lang = (ask || kept) === 'en' ? 'en' : 'zh';

export const isZh = () => lang === 'zh';
export const tr = (en, zh) => lang === 'zh' ? zh : en;
export const onLang = f => { heard.push(f); };
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'zh'; try { localStorage.setItem(KEY, lang); } catch { /* storage is off */ }
  if (ask) try { const u = new URL(location.href); u.searchParams.delete('lang'); history.replaceState(null, '', u); } catch { /* sandboxed */ }
  paint(); for (const f of heard) f();
}

const zhText = new WeakMap(), swap = (e, k, en, get, set) => { const m = zhText.get(e) || zhText.set(e, {}).get(e); m[k] ??= get(); set(tr(en, m[k])); };
function paint() {
  document.documentElement.lang = tr('en', 'zh-CN'); document.title = tr('Weifang in 3D', '潍坊三维城市');
  for (const e of document.querySelectorAll('[data-en]')) swap(e, 't', e.dataset.en, () => e.textContent, v => { e.textContent = v; });
  for (const e of document.querySelectorAll('[data-en-label]')) swap(e, 'l', e.dataset.enLabel, () => e.getAttribute('aria-label'), v => e.setAttribute('aria-label', v));
  for (const e of document.querySelectorAll('[data-en-hint]')) swap(e, 'h', e.dataset.enHint, () => e.placeholder, v => { e.placeholder = v; });
  for (const e of document.querySelectorAll('[data-lang]')) e.hidden = e.dataset.lang !== lang;
}
paint();

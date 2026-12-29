// The desktop app's downloads, read from GitHub, for "Desktop app" on the web and for update news in the app itself.
import { h, dialog, icon } from './dom.js';
const REPO = 'Qvzkenzz/tachyon-engine',
  desk = window.desk || null;
let known;
export const latest = () =>
  (known ||= fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
    .then(r => (r.ok ? r.json() : null))
    .then(
      r =>
        r && {
          version: String(r.tag_name).replace(/^v/, ''),
          files: Object.fromEntries(r.assets.map(a => [a.name, a.browser_download_url])),
        },
    )
    .catch(() => null));
export const newer = (a, b) => {
  const [x, y] = [a, b].map(v => String(v).split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
const KINDS = [
    ['Windows', 'Tachyon-Windows-Setup.exe'],
    ['Mac, M1 or newer', 'Tachyon-Mac-arm64.dmg'],
    ['Mac, Intel', 'Tachyon-Mac-x64.dmg'],
    ['Linux', 'Tachyon-Linux.AppImage'],
  ],
  mine = () => {
    const p = desk?.platform || navigator.userAgentData?.platform || navigator.platform || '';
    return /^win/i.test(p)
      ? 'Windows'
      : /mac|darwin/i.test(p) && navigator.maxTouchPoints < 2
        ? 'Mac'
        : /linux/i.test(p) && !/android/i.test(navigator.userAgent)
          ? 'Linux'
          : '';
  };
export async function getApp() {
  const v = await latest(),
    me = mine(),
    row = ([label, file]) =>
      h(
        'a.btn' + (label.startsWith(me || '-') ? '.main' : ''),
        { href: v.files[file], target: '_blank', rel: 'noopener', style: 'text-decoration:none' },
        icon('import', 17),
        label,
      ),
    list = v ? KINDS.filter(k => v.files[k[1]]) : [];
  const first =
    me === 'Windows'
      ? 'Windows asks once if you trust it: choose More info, then Run anyway.'
      : me === 'Mac'
        ? 'The Mac asks once if you trust it: open the app, then go to System Settings, Privacy & Security and choose Open Anyway.'
        : me
          ? 'Allow the file to run as a program, then open it.'
          : 'The first start asks if you trust it, because the app has no paid certificate.';
  dialog(
    desk ? `Tachyon ${v?.version || ''}` : 'Desktop app',
    h(
      'div',
      { style: 'display:grid;gap:14px' },
      h(
        'p',
        desk
          ? 'A newer version is ready. Your games stay where they are.'
          : 'Games are kept in normal folders on your computer, it works without the internet, and AI apps like Claude Code can edit your game directly.',
      ),
      list.length
        ? h(
            'div',
            { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px' },
            list.sort((a, b) => b[0].startsWith(me || '-') - a[0].startsWith(me || '-')).map(row),
          )
        : h(
            'a.btn.main',
            {
              href: `https://github.com/${REPO}/releases`,
              target: '_blank',
              rel: 'noopener',
              style: 'text-decoration:none;justify-self:start',
            },
            icon('import', 17),
            'Get it from GitHub',
          ),
      h('p', { style: 'color:var(--dim)' }, first),
      desk
        ? null
        : h('p', { style: 'color:var(--dim)' }, 'On an iPad, open this page in Safari and choose Share, then Add to Home Screen.'),
    ),
    null,
  );
}

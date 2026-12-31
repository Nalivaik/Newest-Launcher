import { bridge } from '../services/bridge';
import { button, el, notify } from '../components/ui';
import { icon } from '../components/icons';
import { t } from '../i18n';
import type { LogEntry } from '../types';

export function logsPage(): HTMLElement {
  const page = el('section', 'logs-page');
  const head = el('div', 'library-head');
  const title = el('div');
  title.append(el('h1', '', t('logs')), el('p', '', t('logInfo')));
  const viewer = el('pre', 'log-viewer');
  viewer.tabIndex = 0;
  const search = el('input'); search.type = 'search'; search.placeholder = t('searchLogs');
  search.setAttribute('aria-label', t('searchLogs'));
  const searchLabel = el('label', 'search');
  searchLabel.append(icon('search'), search);
  const toolbar = el('div', 'library-toolbar');
  toolbar.append(searchLabel);
  let logs: LogEntry[] = [];
  const render = () => {
    const query = search.value.toLowerCase();
    const visible = logs.filter(entry => JSON.stringify(entry).toLowerCase().includes(query));
    if (!visible.length) { viewer.textContent = t('logsEmpty'); return; }
    viewer.replaceChildren(...visible.map(entry => {
      const line = el('span', `log-${entry.level.toLowerCase()}`);
      line.append(el('span', 'log-time', entry.timestamp), ` [${entry.level}] ${entry.event} ${entry.message}\n`);
      return line;
    }));
  };
  const refresh = async () => { logs = await bridge.readLogs(); render(); };
  const actions = el('div', 'section-actions');
  actions.append(button(t('refresh'), refresh), button(t('copy'), async () => { await navigator.clipboard.writeText(viewer.textContent ?? ''); notify(t('copied')); }),
    button(t('logsFolder'), () => bridge.openFolder('logs')));
  head.append(title, actions);
  page.append(head, toolbar, viewer);
  search.addEventListener('input', render);
  if (bridge.isDesktop) void refresh().catch(error => { viewer.textContent = String(error); });
  else viewer.textContent = t('preview');
  return page;
}

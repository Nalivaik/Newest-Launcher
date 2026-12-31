import './styles/index.css';
import type { Route, Snapshot } from './types';
import { store, activeProfile } from './state/store';
import { bridge } from './services/bridge';
import { homePage } from './pages/home';
import { instancesPage } from './pages/instances';
import { catalogPage } from './pages/catalog';
import { settingsPage } from './pages/settings';
import { logsPage } from './pages/logs';
import { button, el, iconButton, notifications, reportError, showDialog } from './components/ui';
import { icon } from './components/icons';
import { t } from './i18n';
import { accountDialog, profileKind } from './components/account-dialog';
import { blockIcon, playerHead } from './components/pixel-art';
import { loaderNames } from './components/loaders';
import logoUrl from '../assets/launcher-icon.svg';

const root = document.querySelector<HTMLElement>('#root')!;
const routes: { id: Route; icon: string; group?: string }[] = [
  { id: 'home', icon: 'home' }, { id: 'instances', icon: 'instances', group: 'library' },
  { id: 'modpacks', icon: 'modpacks' }, { id: 'mods', icon: 'mods', group: 'content' },
  { id: 'packs', icon: 'packs' }, { id: 'shaders', icon: 'shaders' }, { id: 'logs', icon: 'logs', group: 'launcher' }, { id: 'settings', icon: 'settings' },
];
let route: Route = 'home';
let disposePage: (() => void) | undefined;
let loading = false;

const routeLabel = (id: Route) => t(id);
function navigate(next: Route): void { if (route === next && root.childElementCount) return; route = next; history.replaceState(null, '', `#${next}`); render(); }
const systemLight = matchMedia('(prefers-color-scheme: light)');
function applySettings(snapshot: Snapshot): void {
  const { theme } = snapshot.settings;
  document.documentElement.dataset.theme = theme === 'system' ? (systemLight.matches ? 'light' : 'dark') : theme;
  document.documentElement.dataset.background = snapshot.settings.background;
  document.documentElement.dataset.animations = String(snapshot.settings.animations);
  document.documentElement.dataset.transparency = String(snapshot.settings.transparency);
  document.documentElement.style.setProperty('--ui-scale', String(snapshot.settings.uiScale));
  document.documentElement.lang = snapshot.settings.language;
}
systemLight.addEventListener('change', () => applySettings(store.get()));

function buildSidebar(): HTMLElement {
  const aside = el('aside', 'sidebar');
  const brand = el('div', 'brand');
  const logo = el('img');
  logo.src = logoUrl;
  logo.alt = '';
  brand.append(logo, el('span', '', 'Newest Launcher'));

  const nav = el('nav', 'menu');
  nav.setAttribute('aria-label', 'Main navigation');
  for (const item of routes) {
    if (item.group) nav.append(el('p', 'nav-label', t(item.group)));
    const control = button(routeLabel(item.id), () => navigate(item.id), `nav-item${route === item.id ? ' active' : ''}`);
    control.dataset.route = item.id;
    if (route === item.id) control.setAttribute('aria-current', 'page');
    control.prepend(icon(item.icon));
    nav.append(control);
  }

  const profile = activeProfile();
  const account = button('', accountDialog, 'profile-card');
  account.setAttribute('aria-label', t('accountTitle'));
  const accountCopy = el('div');
  accountCopy.append(el('strong', '', profile?.username ?? t('noAccount')), el('span', '', profileKind(profile)));
  account.append(playerHead(profile?.username), accountCopy);
  const bottom = el('div', 'sidebar-bottom');
  if (!bridge.isDesktop) bottom.append(el('p', 'desktop-status', t('preview')));
  bottom.append(account);
  aside.append(brand, nav, bottom);
  return aside;
}
function globalSearch(): void {
  if (document.querySelector('dialog[open]')) return;
  const body = el('div', 'global-search-dialog');
  const input = el('input');
  input.type = 'search';
  input.placeholder = t('globalSearch');
  input.setAttribute('aria-label', t('globalSearch'));
  const searchLabel = el('div', 'search');
  searchLabel.append(icon('search'), input);
  const results = el('div', 'search-results');
  const modal = showDialog(t('globalSearch'), body);
  const candidates = [
    ...routes.map(item => ({ text: routeLabel(item.id), detail: '', art: () => icon(item.icon), action: () => { modal.close(); navigate(item.id); } })),
    ...store.get().instances.map(instance => ({
      text: instance.name, detail: `${loaderNames[instance.loader]} ${instance.minecraftVersion}`,
      art: () => blockIcon(instance.loader, instance.id),
      action: async () => { modal.close(); store.set(await bridge.selectInstance(instance.id)); navigate('home'); },
    })),
  ];
  const renderResults = () => {
    const query = input.value.trim().toLocaleLowerCase();
    const matches = candidates.filter(item => `${item.text} ${item.detail}`.toLocaleLowerCase().includes(query));
    results.replaceChildren(...matches.map(item => {
      const result = button('', item.action, 'search-result');
      result.append(item.art(), el('span', '', item.text), el('small', '', item.detail));
      return result;
    }));
    if (!matches.length) results.append(el('p', 'empty-state', t('empty')));
  };
  input.addEventListener('input', renderResults);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') results.querySelector<HTMLButtonElement>('.search-result')?.click();
  });
  body.append(searchLabel, results);
  renderResults();
  input.focus();
}
function notificationDialog(): void {
  const body = el('div', 'notification-list');
  if (!notifications.length) body.append(el('p', 'empty-state', t('noNotifications')));
  for (const item of notifications) {
    const row = el('article', item.error ? 'notification error' : 'notification');
    row.append(el('p', '', item.message), el('time', '', new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(item.time)));
    body.append(row);
  }
  showDialog(t('notifications'), body);
}
function buildTopbar(): HTMLElement {
  const header = el('header', 'topbar');
  const search = button('', globalSearch, 'search-trigger');
  search.append(icon('search'), el('span', '', t('globalSearch')), el('kbd', '', 'Ctrl K'));
  const actions = el('div', 'top-actions');
  const news = button(t('officialNews'), () => bridge.openExternal('https://www.minecraft.net/en-us/articles'), 'soft-button ghost-button');
  news.append(icon('external'));
  actions.append(news, iconButton('bell', t('notifications'), notificationDialog));
  header.append(search, actions);
  return header;
}
function currentPage(): HTMLElement { disposePage?.(); disposePage = undefined; if (route === 'home') return homePage(navigate); if (route === 'instances') return instancesPage(); if (route === 'settings') return settingsPage(); if (route === 'logs') return logsPage(); const catalogue = catalogPage(route); disposePage = catalogue.dispose; return catalogue.element; }
let renderedRoute: Route | undefined;
function render(): void {
  applySettings(store.get());
  // State updates rebuild the page, so keep the reader where they were and only animate real navigation.
  const entering = renderedRoute !== route;
  const scrollTop = entering ? 0 : document.querySelector('#content')?.scrollTop ?? 0;
  renderedRoute = route;
  const shell = el('div', 'shell');
  shell.dataset.route = route;
  // Home controls always sit on the dark artwork, whatever the theme.
  const app = el('div', route === 'home' ? 'app on-art' : 'app');
  const content = el('main', entering ? 'content entering' : 'content');
  content.id = 'content';
  content.append(currentPage());
  app.append(buildTopbar(), content);
  shell.append(buildSidebar(), app);
  root.replaceChildren(shell);
  content.scrollTop = scrollTop;
}
async function bootstrap(): Promise<void> { loading = true; try { store.set(await bridge.bootstrap()); } catch (error) { reportError(error); } finally { loading = false; render(); } }
store.subscribe(() => { if (!loading) render(); });
document.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); globalSearch(); } if ((event.ctrlKey || event.metaKey) && event.key === ',') { event.preventDefault(); navigate('settings'); } if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r' && ['mods', 'packs', 'shaders', 'modpacks'].includes(route)) { event.preventDefault(); document.querySelector<HTMLButtonElement>('#refreshCatalog')?.click(); } });
const hashRoute = location.hash.slice(1) as Route; if (routes.some(item => item.id === hashRoute)) route = hashRoute; void bootstrap();

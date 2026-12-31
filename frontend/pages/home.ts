import { activeInstance, store } from '../state/store';
import { bridge } from '../services/bridge';
import { button, el, formatBytes, iconButton, reportError } from '../components/ui';
import { icon } from '../components/icons';
import { blockIcon } from '../components/pixel-art';
import { instanceForm } from '../components/instance-form';
import { installMinecraft, launchMinecraft, stopMinecraft } from '../components/minecraft-actions';
import { loaderNames } from '../components/loaders';
import { t } from '../i18n';
import type { GameStatus, Instance, Route } from '../types';

type Navigate = (route: Route) => void;

const idleStatus: GameStatus = {
  instanceId: null, phase: 'idle', message: '', completedFiles: 0, totalFiles: 0,
  completedBytes: 0, totalBytes: 0, pid: null, lastError: null,
};

function installationLabel(instance: Instance): string {
  if (instance.installationState === 'installed') return t('installed');
  if (instance.installationState === 'corrupted') return t('corrupted');
  return t('notInstalled');
}

function restingNote(instance: Instance): string {
  if (instance.installationState === 'installed') return '';
  return instance.installationState === 'corrupted' ? t('repairLaunch') : t('firstLaunch');
}

function welcome(navigate: Navigate): HTMLElement {
  const hero = el('div', 'home-hero');
  const actions = el('div', 'play-controls');
  const create = button('', () => instanceForm(), 'play');
  create.append(icon('plus'), el('span', '', t('create')));
  actions.append(create, button(t('browse'), () => navigate('mods')));
  hero.append(el('h1', '', t('heroTitle')), el('p', 'home-summary', t('heroDescription')), actions);
  return hero;
}

function launchPanel(instance: Instance, page: HTMLElement): HTMLElement {
  const hero = el('div', 'home-hero');
  const state = el('p');
  const summary = [`${loaderNames[instance.loader]} ${instance.minecraftVersion}`, `${Math.round(instance.ramMb / 102.4) / 10} GiB`];
  if (instance.mods.length) summary.splice(1, 0, `${t('modCount')}: ${instance.mods.length}`);

  const play = el('button', 'play');
  play.type = 'button';
  const playText = el('span');
  play.append(icon('play'), playText);
  const stop = button('', async () => { renderStatus(await stopMinecraft(instance.id)); }, 'play stop');
  stop.append(icon('stop'), el('span', '', t('stop')));

  const note = el('p', 'launch-note');
  note.id = 'launchNote';
  note.setAttribute('role', 'status');
  play.setAttribute('aria-describedby', note.id);
  const progress = el('progress', 'launch-progress');
  progress.setAttribute('aria-label', t('installing'));

  function renderStatus(status: GameStatus): void {
    const phase = status.instanceId === instance.id ? status.phase : 'idle';
    const resting = phase === 'idle' || phase === 'installed' || phase === 'failed';
    const failure = resting && status.instanceId === instance.id ? status.lastError ?? (phase === 'failed' ? status.message : null) : null;

    stop.hidden = phase !== 'running';
    play.hidden = phase === 'running';
    play.disabled = !resting || !bridge.isDesktop;
    playText.textContent = phase === 'installing' ? t('installing') : !resting ? t('launching')
      : instance.installationState === 'installed' ? t('play') : t('installAndPlay');

    state.className = `state ${failure ? 'failed' : phase === 'running' ? 'running' : instance.installationState}`;
    state.textContent = failure ? t('failed') : phase === 'running' ? t('running') : installationLabel(instance);

    const downloading = phase === 'installing' && status.totalBytes > 0;
    progress.hidden = !downloading;
    if (downloading) { progress.max = status.totalBytes; progress.value = status.completedBytes; }

    note.classList.toggle('error-text', Boolean(failure));
    const text = failure ?? (resting ? restingNote(instance) : phase === 'running' ? '' : downloading
      ? `${status.message} · ${status.completedFiles}/${status.totalFiles} · ${formatBytes(status.completedBytes)} / ${formatBytes(status.totalBytes)}`
      : status.lastError ?? status.message);
    // The status is polled; only touch the live region when its text changes.
    if (note.textContent !== text) note.textContent = text;
  }

  play.addEventListener('click', () => {
    if (!bridge.isDesktop || play.disabled) return;
    renderStatus({ ...idleStatus, instanceId: instance.id, phase: instance.installationState === 'installed' ? 'launching' : 'installing' });
    void launchMinecraft(instance).then(renderStatus).catch(error => {
      renderStatus({ ...idleStatus, instanceId: instance.id, phase: 'failed', lastError: error instanceof Error ? error.message : String(error) });
      reportError(error);
    });
  });
  renderStatus(idleStatus);

  const actions = el('div', 'play-controls');
  const framed = 'icon-button framed';
  const installed = instance.installationState === 'installed';
  actions.append(play, stop,
    iconButton('settings', t('quickSettings'), () => instanceForm(instance), framed),
    iconButton('folder', t('folder'), () => bridge.openFolder('instance', instance.id), framed),
    iconButton(installed ? 'shield' : 'download', installed ? t('verify') : t('install'), () => installMinecraft(instance), framed));
  hero.append(state, el('h1', '', instance.name), el('p', 'home-summary', summary.join(' · ')), actions, progress, note);

  if (bridge.isDesktop) {
    const refreshStatus = (): void => {
      void bridge.minecraftStatus(instance.id).then(status => {
        if (page.isConnected) renderStatus(status);
      }).catch(() => undefined).finally(() => {
        if (page.isConnected) window.setTimeout(refreshStatus, 1500);
      });
    };
    window.setTimeout(refreshStatus, 500);
  }
  return hero;
}

function shelf(navigate: Navigate): HTMLElement {
  const { instances, activeInstanceId } = store.get();
  const section = el('section', 'home-shelf');
  const head = el('div', 'panel-head');
  head.append(el('h2', '', t('yourLibrary')), button(t('openLibrary'), () => navigate('instances'), 'soft-button ghost-button'));
  const tiles = el('div', 'home-tiles');
  for (const item of instances) {
    const tile = button('', async () => { store.set(await bridge.selectInstance(item.id)); }, `home-tile${item.id === activeInstanceId ? ' active' : ''}`);
    tile.setAttribute('aria-pressed', String(item.id === activeInstanceId));
    const text = el('div');
    text.append(el('strong', '', item.name), el('small', '', `${loaderNames[item.loader]} ${item.minecraftVersion}`));
    tile.append(blockIcon(item.loader, item.id), text);
    tiles.append(tile);
  }
  section.append(head, tiles);
  return section;
}

export function homePage(navigate: Navigate): HTMLElement {
  const page = el('section', 'home-page');
  const instance = activeInstance();
  page.append(instance ? launchPanel(instance, page) : welcome(navigate));
  if (store.get().instances.length) page.append(shelf(navigate));
  return page;
}

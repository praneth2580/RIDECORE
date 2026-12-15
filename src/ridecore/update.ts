import { useSyncExternalStore } from 'react';
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { downloadPolicy } from './engine';

/**
 * RIDECORE's own updates, checked from Settings → Updates.
 *
 * TrailCompass's check (src/services/app-update.service.ts) looks at TrailCompass's
 * releases, so RIDECORE leaves it out and asks its own website instead: the Pages
 * workflow copies each ridecore-v<version> release there, APK and all, as
 * download/latest.json (the site is on a CDN; GitHub's downloads stall on many mobile
 * networks). Android's installer does the rest (TrailCompass's AppUpdater plugin),
 * and only takes an APK signed with the same key.
 */

/** Native side: android/app/src/main/java/com/praneth2580/trailcompass/AppUpdaterPlugin.java */
interface AppUpdaterPlugin {
  download(options: { url: string; fileName: string }): Promise<{ path: string }>;
  install(options: { path: string }): Promise<{ status: 'started' | 'needs-permission' }>;
  canInstall(): Promise<{ value: boolean }>;
  addListener(eventName: 'progress', listener: (progress: { bytes: number; total: number }) => void): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterPlugin>('AppUpdater');

export const SITE_URL = 'https://praneth2580.github.io/RIDECORE/';
const LATEST_URL = `${SITE_URL}download/latest.json`;
const APK_PATH = /^download\/[A-Za-z0-9._-]+\.apk$/;
/** As many lines of the notes as the Updates page shows (the release script's notes). */
const NOTE_LINES = 5;

export interface Release {
  /** e.g. "3.2.0" */
  version: string;
  apkUrl: string;
  apkName: string;
  sizeBytes: number;
  /** The first few lines of the release notes, markdown stripped. */
  notes: string[];
}

export type UpdateStatus =
  /** Outside the Android app: nothing to install into. */
  | { state: 'phone-only' }
  | { state: 'idle'; current: string }
  | { state: 'checking'; current: string }
  | { state: 'latest'; current: string }
  | { state: 'found'; current: string; release: Release }
  | { state: 'getting'; current: string; release: Release; bytes: number; total: number }
  /** Android's installer is on screen; the app restarts once it's done. */
  | { state: 'installing'; current: string; release: Release; path: string }
  /** Android asks the rider to allow RIDECORE to install apps first. */
  | { state: 'needs-permission'; current: string; release: Release; path: string }
  | { state: 'failed'; current: string; message: string; release?: Release; path?: string };

let status: UpdateStatus = { state: 'idle', current: '' };
let started = false;
const listeners = new Set<() => void>();

function set(next: UpdateStatus): void {
  status = next;
  for (const listener of listeners) listener();
}

/** Where the update stands, kept current. */
export function useUpdate(): UpdateStatus {
  return useSyncExternalStore(subscribe, () => status);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) {
    started = true;
    void installedVersion().then((current) => {
      if (status.state === 'idle') set(current ? { state: 'idle', current } : { state: 'phone-only' });
    });
  }
  return () => listeners.delete(listener);
}

async function installedVersion(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return (await App.getInfo()).version;
  } catch {
    return null;
  }
}

/** What the Update key does now: check, get the update, or carry on installing it. */
export function pressUpdate(): void {
  switch (status.state) {
    case 'idle':
    case 'latest':
      void check(status.current);
      return;
    case 'failed':
      if (status.release) void get(status.current, status.release, status.path);
      else void check(status.current);
      return;
    case 'found':
      void get(status.current, status.release);
      return;
    case 'installing':
    case 'needs-permission':
      void get(status.current, status.release, status.path);
      return;
    default:
  }
}

async function check(current: string): Promise<void> {
  set({ state: 'checking', current });
  try {
    const response = await fetch(LATEST_URL, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`the website said ${response.status}`);
    const release = parseLatest(await response.json());
    if (!release) throw new Error('the website has no release');
    set(compareVersions(release.version, current) > 0 ? { state: 'found', current, release } : { state: 'latest', current });
  } catch (e) {
    set({ state: 'failed', current, message: `Couldn't check: ${e instanceof Error ? e.message : 'no connection'}` });
  }
}

/** Download the release (unless it's already here) and hand it to Android's installer. */
async function get(current: string, release: Release, downloaded?: string): Promise<void> {
  let path = downloaded ?? null;
  if (!path && !downloadPolicy.canDownload()) {
    set({ state: 'failed', current, release, message: 'Downloads are set to Wi-Fi only' });
    return;
  }
  let progress: PluginListenerHandle | null = null;
  try {
    if (!path) {
      set({ state: 'getting', current, release, bytes: 0, total: release.sizeBytes });
      progress = await AppUpdater.addListener('progress', ({ bytes, total }) => {
        if (status.state === 'getting') set({ ...status, bytes, total: total > 0 ? total : release.sizeBytes });
      });
      path = (await AppUpdater.download({ url: release.apkUrl, fileName: release.apkName })).path;
    }
    const { status: result } = await AppUpdater.install({ path });
    if (result === 'needs-permission') {
      set({ state: 'needs-permission', current, release, path });
      afterPermission(path);
    } else {
      set({ state: 'installing', current, release, path });
    }
  } catch (e) {
    set({ state: 'failed', current, release, path: path ?? undefined, message: e instanceof Error ? e.message : 'Download failed' });
  } finally {
    await progress?.remove();
  }
}

/** Back from "Install unknown apps" with it allowed: carry on installing. */
function afterPermission(path: string): void {
  // Once: not allowed, it waits for the key again (opening Android's settings again would loop).
  const listening = App.addListener('resume', async () => {
    void listening.then((listener) => listener.remove());
    if (status.state !== 'needs-permission' || status.path !== path) return;
    const { value } = await AppUpdater.canInstall().catch(() => ({ value: false }));
    if (value && status.state === 'needs-permission') void get(status.current, status.release, path);
  });
}

/** download/latest.json, as the Pages workflow writes it → the release, or null if unusable. */
export function parseLatest(raw: unknown): Release | null {
  const latest = raw as { version?: unknown; apk?: unknown; size?: unknown; notes?: unknown } | null;
  if (!latest || typeof latest.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(latest.version)) return null;
  if (typeof latest.apk !== 'string' || !APK_PATH.test(latest.apk)) return null;
  return {
    version: latest.version,
    apkUrl: `${SITE_URL}${latest.apk}`,
    apkName: latest.apk.slice('download/'.length),
    sizeBytes: typeof latest.size === 'number' ? latest.size : 0,
    notes: noteLines(latest.notes),
  };
}

function noteLines(notes: unknown): string[] {
  if (typeof notes !== 'string') return [];
  return notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*+]|#{1,6}|\d+\.)\s+/, '').replace(/[*_`]/g, '').trim())
    .filter(Boolean)
    .slice(0, NOTE_LINES);
}

/** Dotted versions, numerically: 3.10.0 is newer than 3.9.0. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** The Update key's line under its name. */
export function updateWords(update: UpdateStatus): string {
  switch (update.state) {
    case 'phone-only':
      return 'Phone only';
    case 'idle':
      return 'Tap to check';
    case 'checking':
      return 'Checking…';
    case 'latest':
      return 'Up to date';
    case 'found':
      return `Get ${update.release.version}`;
    case 'getting':
      return update.total > 0 ? `${Math.round((update.bytes / update.total) * 100)}%` : 'Getting…';
    case 'installing':
      return 'Installing…';
    case 'needs-permission':
      return 'Allow installs';
    case 'failed':
      return 'Try again';
  }
}

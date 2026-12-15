/**
 * The phone RIDECORE runs on, kept for it alone: the screen layout the rider picked,
 * RIDECORE as the home screen, the phone's other apps to open from it, the music they
 * play, and the whole screen, Android's own bars hidden. Native side:
 * android/app/src/main/java/com/praneth2580/ridecore/RideCoreDevicePlugin.java
 */
import { registerPlugin, WebPlugin, type PluginListenerHandle } from '@capacitor/core';

export type Layout = 'landscape' | 'portrait';

export interface HomeStatus {
  /** False in a browser: there is no home screen to be. */
  supported: boolean;
  /** Pressing Home opens RIDECORE. */
  isHome: boolean;
}

/** One of the phone's apps, as the home screen lists it. */
export interface PhoneApp {
  packageName: string;
  /** The activity that opens it, when the app has more than one way in. */
  activity?: string;
  label: string;
  /** A PNG data URL; missing when the icon wouldn't draw. */
  icon?: string;
}

/** What the phone's music apps play (Spotify, YouTube Music, a podcast app…). */
export interface PhoneMedia {
  /** False in a browser: there's no phone to play anything. */
  supported: boolean;
  /** Notification access given, so what plays can be seen. Controls work without it. */
  access: boolean;
  /** Something is playing or paused that can be shown. */
  active: boolean;
  playing: boolean;
  title?: string;
  artist?: string;
  /** The app playing it, by name and package. */
  app?: string;
  packageName?: string;
  /** The cover, as a JPEG data URL. */
  art?: string;
}

export type MediaAction = 'play' | 'pause' | 'toggle' | 'next' | 'previous';

/** The phone's connection, as the dash shows it. */
export interface PhoneNetwork {
  airplane: boolean;
  /** A SIM is in. */
  sim: boolean;
  /** The SIM's signal, 0 (none) to 4 bars; left out where the phone won't say. */
  level?: number;
  /** The mobile network's name. */
  operator?: string;
  /** On Wi-Fi, or on mobile data, right now. */
  wifi: boolean;
  mobileData: boolean;
  /** The internet actually reachable. */
  online: boolean;
}

/** A headset to hear navigation in: a helmet's Bluetooth intercom, or wired earphones. */
export interface PhoneHeadset {
  connected: boolean;
  kind?: 'bluetooth' | 'wired';
  name?: string;
}

export interface PhoneStatus {
  /** False in a browser, which can't tell. */
  supported: boolean;
  network?: PhoneNetwork;
  headset?: PhoneHeadset;
}

export const NO_PHONE_STATUS: PhoneStatus = { supported: false };

/** How far in from each edge the page keeps its words: the camera's cut-out, in CSS pixels. */
export interface ScreenSides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_CUTOUT: ScreenSides = { top: 0, right: 0, bottom: 0, left: 0 };

interface RideCoreDevicePlugin {
  /** Undefined until the rider has picked one. */
  getLayout(): Promise<{ layout?: Layout }>;
  /** Kept, and the screen held that way from now on, app restarts included. */
  setLayout(options: { layout: Layout }): Promise<void>;
  getHomeStatus(): Promise<HomeStatus>;
  openHomeSettings(): Promise<void>;
  openSettings(): Promise<void>;
  /** The phone's apps; supported is false in a browser, which has none to list. */
  listApps(): Promise<{ supported: boolean; apps: PhoneApp[] }>;
  openApp(options: { packageName: string; activity?: string }): Promise<void>;
  getMedia(): Promise<PhoneMedia>;
  /** To the app shown playing, else to whichever played last, as a headset's buttons do. */
  mediaControl(options: { action: MediaAction }): Promise<void>;
  /** Android's notification access screen, to let RIDECORE see what plays. */
  openMediaAccess(): Promise<void>;
  /** SIM and signal, Wi-Fi or offline, airplane mode, a headset. */
  getStatus(): Promise<PhoneStatus>;
  /** The camera's cut-out, which RIDECORE draws under now that Android's bars are hidden. */
  getCutout(): Promise<ScreenSides>;
  /** The phone turned, so the cut-out is on another side. */
  addListener(eventName: 'cutout', listener: (cutout: ScreenSides) => void): Promise<PluginListenerHandle>;
  /** Home pressed while RIDECORE is the home screen. */
  addListener(eventName: 'home', listener: () => void): Promise<PluginListenerHandle>;
  /** The connection or the headset changed. The signal level isn't pushed: read it again. */
  addListener(eventName: 'status', listener: (status: PhoneStatus) => void): Promise<PluginListenerHandle>;
  /** What plays changed: another song, paused, another app. */
  addListener(eventName: 'media', listener: (media: PhoneMedia) => void): Promise<PluginListenerHandle>;
  /**
   * Text shared to RIDECORE that started it (Android's share sheet: Google Maps' Share),
   * once: taken, it's gone. Shares while RIDECORE runs come as 'shared'.
   */
  takeShared(): Promise<{ text?: string }>;
  /** Text shared to RIDECORE while it runs. */
  addListener(eventName: 'shared', listener: (shared: { text: string }) => void): Promise<PluginListenerHandle>;
  /**
   * A short Google Maps link (maps.app.goo.gl) followed to the long one it stands for.
   * Done by the phone: the page can't see where a redirect goes.
   */
  resolveLink(options: { url: string }): Promise<{ url: string }>;
}

export const NO_PHONE_MEDIA: PhoneMedia = { supported: false, access: false, active: false, playing: false };

const LAYOUT_KEY = 'ridecore.layout';

/** In a browser: the choice is kept, but the window decides the layout. */
class RideCoreDeviceWeb extends WebPlugin implements RideCoreDevicePlugin {
  async getLayout(): Promise<{ layout?: Layout }> {
    const layout = localStorage.getItem(LAYOUT_KEY);
    return layout === 'landscape' || layout === 'portrait' ? { layout } : {};
  }

  async setLayout({ layout }: { layout: Layout }): Promise<void> {
    localStorage.setItem(LAYOUT_KEY, layout);
  }

  async getHomeStatus(): Promise<HomeStatus> {
    return { supported: false, isHome: false };
  }

  async openHomeSettings(): Promise<void> {}

  async openSettings(): Promise<void> {}

  async listApps(): Promise<{ supported: boolean; apps: PhoneApp[] }> {
    return { supported: false, apps: [] };
  }

  async openApp(): Promise<void> {}

  async getMedia(): Promise<PhoneMedia> {
    return NO_PHONE_MEDIA;
  }

  async mediaControl(): Promise<void> {}

  async openMediaAccess(): Promise<void> {}

  async getStatus(): Promise<PhoneStatus> {
    return NO_PHONE_STATUS;
  }

  async getCutout(): Promise<ScreenSides> {
    return NO_CUTOUT;
  }

  async takeShared(): Promise<{ text?: string }> {
    return {};
  }

  /** A browser can't follow it: paste the long link instead. */
  async resolveLink(): Promise<{ url: string }> {
    throw new Error('Open the link in a browser, then paste the long one');
  }
}

// One instance, made now: given a factory, Capacitor can make two when calls come at
// once on start-up, and a listener added to the first never hears events sent to the second.
export const device = registerPlugin<RideCoreDevicePlugin>('RideCoreDevice', {
  web: new RideCoreDeviceWeb(),
});

const KEEP_ON_KEY = 'ridecore.keepScreenOn';

/** Keep the screen on all the time, not just while navigating. On unless turned off. */
export function loadKeepScreenOn(): boolean {
  return localStorage.getItem(KEEP_ON_KEY) !== 'false';
}

export function saveKeepScreenOn(on: boolean): void {
  localStorage.setItem(KEEP_ON_KEY, String(on));
}

import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import {
  getSpeedZoom,
  mapPackService,
  mapService,
  rideLogService,
  setSpeedZoom,
  SPEED_ZOOM_MULTIPLIERS,
  type MapPackMeta,
} from '../engine';
import type { DashShows } from '../dash';
import type { ScreenMode } from '../daylight';
import { device, type HomeStatus, type Layout } from '../device';
import {
  BatteryIcon,
  ClockIcon,
  CompassIcon,
  FlagIcon,
  FuelIcon,
  GaugeIcon,
  GearIcon,
  GlowIcon,
  GpsIcon,
  HeadsetIcon,
  HomeIcon,
  MapIcon,
  MountIcon,
  MusicIcon,
  OfflineIcon,
  RecordIcon,
  ScreenOnIcon,
  SearchIcon,
  SignalIcon,
  SunIcon,
  UpdateIcon,
  VoiceIcon,
  ZoomIcon,
} from '../components/Icons';
import { usePhoneMedia } from '../media';
import { ModuleSettings } from '../components/ModuleSettings';
import { Key } from '../components/Key';
import { Locked } from '../components/Locked';
import { Pager, type PagerHandle } from '../components/Pager';
import { useIsRiding } from '../riding';
import { bytes } from '../format';
import { pressUpdate, updateWords, useUpdate } from '../update';

interface SettingsPageProps {
  layout: Layout;
  onLayout: (layout: Layout) => void;
  keepOn: boolean;
  onKeepOn: (on: boolean) => void;
  /** Also on the trip page while navigating, so it's kept above both. */
  voiceOn: boolean;
  onVoice: (on: boolean) => void;
  /** What the dash shows, just below this page. */
  dash: DashShows;
  onDash: (shows: DashShows) => void;
  /** Day or night screen: the sun's (auto), or pinned. */
  screenMode: ScreenMode;
  onScreenMode: (mode: ScreenMode) => void;
  /** Settings' own pages, for the handlebar's left and right. */
  pagerRef?: Ref<PagerHandle>;
}

const SCREEN_MODES: ScreenMode[] = ['auto', 'day', 'night'];
const SCREEN_MODE_WORDS: Record<ScreenMode, string> = { auto: 'Auto, by the sun', day: 'Day', night: 'Night' };

const onOff = (on: boolean) => (on ? 'On' : 'Off');

/**
 * Settings as a device has them: keys to tap, lit when on, six to a page, the pages
 * swiped sideways (never a list to scroll in gloves). What the dash shows first, as this
 * sits right above it. Riding, only voice and day & night: the rest waits for a stop.
 */
export function SettingsPage({
  layout,
  onLayout,
  keepOn,
  onKeepOn,
  voiceOn,
  onVoice,
  dash,
  onDash,
  screenMode,
  onScreenMode,
  pagerRef,
}: SettingsPageProps) {
  const [autoRecord, setAutoRecord] = useState(() => rideLogService.getAutoRecord());
  const [pins, setPins] = useState(() => mapService.overlaysOnMap());
  const [speedZoom, setSpeedZoomState] = useState(getSpeedZoom);
  const riding = useIsRiding();

  /** A key for one part of the dash. */
  const part = (key: keyof DashShows, label: string, icon: ReactNode) => (
    <Key icon={icon} label={label} state={onOff(dash[key])} on={dash[key]} onClick={() => onDash({ ...dash, [key]: !dash[key] })} />
  );

  // One key for three values: each tap the next, round again after the last.
  const zoomAt = SPEED_ZOOM_MULTIPLIERS.indexOf(speedZoom);
  const nextZoom = () => {
    const next = SPEED_ZOOM_MULTIPLIERS[(zoomAt + 1) % SPEED_ZOOM_MULTIPLIERS.length]!;
    setSpeedZoom(next);
    setSpeedZoomState(next);
  };

  // The weather in both its places, the dash's face and the top line, on one key.
  const weatherOn = dash.weather || dash.topWeather;
  const weather = (
    <Key
      icon={<SunIcon />}
      label="Weather"
      state={onOff(weatherOn)}
      on={weatherOn}
      onClick={() => onDash({ ...dash, weather: !weatherOn, topWeather: !weatherOn })}
    />
  );
  const voice = <Key icon={<VoiceIcon />} label="Voice" state={onOff(voiceOn)} on={voiceOn} onClick={() => onVoice(!voiceOn)} />;
  const dayNight = (
    <Key
      icon={<SunIcon />}
      label="Day & night"
      state={SCREEN_MODE_WORDS[screenMode]}
      steps={{ count: SCREEN_MODES.length, at: SCREEN_MODES.indexOf(screenMode) }}
      onClick={() => onScreenMode(SCREEN_MODES[(SCREEN_MODES.indexOf(screenMode) + 1) % SCREEN_MODES.length]!)}
    />
  );

  if (riding) {
    return (
      <Locked title="Stop to change settings" text="Voice and the screen stay here while you ride.">
        {voice}
        {dayNight}
      </Locked>
    );
  }

  return (
    <Pager ref={pagerRef} axis="x" hold={null} onPage={() => undefined} returnAfterMs={SETTINGS_RETURN_MS}>
      <SettingsSheet title="On the dash">
        {part('speed', 'Speed', <GaugeIcon />)}
        {part('map', 'Map', <MapIcon />)}
        {part('trip', 'Trip', <FlagIcon />)}
        {part('whereTo', 'Where to', <SearchIcon />)}
        {part('music', 'Music', <MusicIcon />)}
        {weather}
      </SettingsSheet>

      <SettingsSheet title="Top line">
        {part('clock', 'Clock', <ClockIcon />)}
        {part('heading', 'Heading', <CompassIcon />)}
        {part('network', 'Network', <SignalIcon level={3} />)}
        {part('gps', 'GPS', <GpsIcon />)}
        {part('headset', 'Headset', <HeadsetIcon />)}
        {part('battery', 'Battery', <BatteryIcon />)}
      </SettingsSheet>

      <SettingsSheet title="Riding">
        {voice}
        {part('turnGlow', 'Turn glow', <GlowIcon />)}
        <Key
          icon={<ZoomIcon />}
          label="Speed zoom"
          state={`×${speedZoom}`}
          steps={{ count: SPEED_ZOOM_MULTIPLIERS.length, at: zoomAt }}
          onClick={nextZoom}
        />
        <Key
          icon={<FuelIcon />}
          label="Fuel & food"
          state={onOff(pins)}
          on={pins}
          onClick={() => {
            mapService.setOverlaysShown(!pins);
            setPins(!pins);
          }}
        />
        <Key
          icon={<RecordIcon />}
          label="Auto-record"
          state={autoRecord ? 'Every trip' : 'Off'}
          on={autoRecord}
          onClick={() => {
            rideLogService.setAutoRecord(!autoRecord);
            setAutoRecord(!autoRecord);
          }}
        />
        {dayNight}
      </SettingsSheet>

      <SettingsSheet title="Phone" scroll>
        <PhoneKeys>
          <Key icon={<ScreenOnIcon />} label="Screen on" state={keepOn ? 'Always' : 'Navigating'} on={keepOn} onClick={() => onKeepOn(!keepOn)} />
          <Key
            icon={<MountIcon />}
            label="Mounted"
            state={layout === 'landscape' ? 'Landscape' : 'Portrait'}
            steps={{ count: 2, at: layout === 'landscape' ? 0 : 1 }}
            onClick={() => onLayout(layout === 'landscape' ? 'portrait' : 'landscape')}
          />
        </PhoneKeys>
      </SettingsSheet>

      <SettingsSheet title="Handlebar module" scroll fill={false}>
        <ModuleSettings />
      </SettingsSheet>

      <SettingsSheet title="Updates" scroll>
        <UpdateKeys />
      </SettingsSheet>
    </Pager>
  );
}

/** Left on a settings page this long, Settings opens on its first page next time. */
const SETTINGS_RETURN_MS = 60_000;

/**
 * One page of Settings: its name and up to six keys, which share the page's height (so
 * they're as big as the screen allows, and never cut off). Phone's offline maps list and
 * the module's guide scroll under their keys.
 */
function SettingsSheet({ title, scroll, fill = true, children }: { title: string; scroll?: boolean; fill?: boolean; children: ReactNode }) {
  return (
    <section
      className="rc-settings-sheet"
      data-scroll={scroll ? 'true' : undefined}
      data-fill={fill ? 'true' : undefined}
      aria-label={title}
    >
      <h3 className="rc-section">{title}</h3>
      {scroll ? children : <div className="rc-keys">{children}</div>}
    </section>
  );
}

/**
 * The phone around RIDECORE, after the keys given (screen on, how it's mounted): whether
 * it's the home screen, what plays, the maps kept for riding without signal, and the way
 * out to Android's own settings.
 */
function PhoneKeys({ children }: { children: ReactNode }) {
  const [home, setHome] = useState<HomeStatus | null>(null);
  const [packs, setPacks] = useState<MapPackMeta[] | null>(null);
  const [showPacks, setShowPacks] = useState(false);
  const media = usePhoneMedia();

  // Checked again on coming back from Android's settings.
  useEffect(() => {
    const check = () =>
      void device
        .getHomeStatus()
        .then(setHome)
        .catch(() => setHome({ supported: false, isHome: false }));
    check();
    const listener = CapacitorApp.addListener('resume', check);
    return () => void listener.then((l) => l.remove());
  }, []);

  useEffect(() => {
    let live = true;
    const load = () =>
      void mapPackService
        .list()
        .then((list) => live && setPacks(list))
        .catch(() => live && setPacks([]));
    void mapPackService.init().then(load, load);
    const off = mapPackService.subscribe(load);
    return () => {
      live = false;
      off();
    };
  }, []);

  const homeState = !home ? '…' : !home.supported ? 'Phone only' : home.isHome ? 'RIDECORE' : 'Tap to set';
  const packState = !packs ? '…' : packs.length === 0 ? 'None' : `${packs.length} · ${bytes(packs.reduce((sum, pack) => sum + pack.bytes, 0))}`;

  return (
    <>
      <div className="rc-keys">
        {children}
        <Key
          icon={<HomeIcon />}
          label="Home app"
          state={homeState}
          on={home?.isHome ?? false}
          onClick={() => {
            if (home?.supported) void device.openHomeSettings();
          }}
        />
        <Key
          icon={<MusicIcon />}
          label="Music info"
          state={!media.supported ? 'Phone only' : media.access ? 'Allowed' : 'Tap to allow'}
          on={media.access}
          onClick={() => {
            if (media.supported) void device.openMediaAccess();
          }}
        />
        <Key icon={<OfflineIcon />} label="Offline maps" state={packState} onClick={() => setShowPacks((shown) => !shown)} />
        <Key icon={<GearIcon />} label="Phone settings" state="Wi-Fi, Bluetooth…" onClick={() => void device.openSettings()} />
      </div>
      {showPacks ? (
        packs && packs.length > 0 ? (
          <ul className="rc-packs">
            {packs.map((pack) => (
              <li key={pack.id}>
                <b>{pack.name}</b>
                <small>
                  {pack.kind === 'route' ? 'Trip' : 'Area'} · {bytes(pack.bytes)} · {Math.round((pack.saved / Math.max(1, pack.tiles)) * 100)}%
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rc-note">Maps saved for trips or areas let you ride without signal.</p>
        )
      ) : null}
    </>
  );
}

/**
 * RIDECORE's own updates (update.ts): one key that checks the website, then gets the
 * newer version and hands it to Android's installer. What's new shows under it.
 */
function UpdateKeys() {
  const update = useUpdate();
  const current = 'current' in update && update.current ? update.current : null;
  const release = 'release' in update ? update.release : undefined;
  return (
    <>
      <div className="rc-keys">
        <Key
          icon={<UpdateIcon />}
          label="Update"
          state={updateWords(update)}
          onClick={pressUpdate}
        />
      </div>
      <p className="rc-note">
        {current ? `This is RIDECORE ${current}.` : 'Updates install in the Android app.'}
        {update.state === 'latest' ? ' It\'s the newest.' : null}
        {update.state === 'failed' ? ` ${update.message}.` : null}
        {update.state === 'needs-permission' ? ' Allow RIDECORE to install apps, then come back.' : null}
      </p>
      {release && update.state !== 'failed' ? (
        <>
          <h4 className="rc-update-head">New in {release.version}{release.sizeBytes > 0 ? ` · ${bytes(release.sizeBytes)}` : ''}</h4>
          {release.notes.length > 0 ? (
            <ul className="rc-update-notes">
              {release.notes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </>
  );
}

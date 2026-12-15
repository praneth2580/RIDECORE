import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import {
  formatManeuverDistance,
  maneuverKind,
  mapService,
  MapView,
  navigationService,
  signalWarningLabel,
  structureSign,
  type RideRecord,
} from '../engine';
import type { RideCoreState } from '../app/useRideCore';
import { CloseIcon, LocateIcon, SearchIcon } from './Icons';
import { ManeuverGlyph } from './ManeuverGlyph';
import { SignalGlyph, StructureGlyph } from './RoadSigns';

/**
 * dash: the map across the middle of the dash, edges faded into the black, a display
 * that always follows the rider and zooms with speed; swipes go through it to the
 * pages, a tap opens it. map: the map taking the screen,
 * to look around or at a ride. route: the map taking the screen to choose a route.
 */
export type ZoneMode = 'dash' | 'map' | 'route';

interface MapZoneProps {
  core: RideCoreState;
  mode: ZoneMode;
  followGps: boolean;
  onFollowGps: (follow: boolean) => void;
  /** False while another page is in view: the camera rests. */
  visible: boolean;
  /** The rider switched the dash's map off: only the turn, or Where to, shows there. */
  mapShown: boolean;
  /** The rider switched the dash's Where to button off. */
  whereToShown: boolean;
  /** The dash's map was tapped. */
  onOpen: () => void;
  /** The map taking the screen was closed. */
  onClose: () => void;
  onWhereTo: () => void;
  /** "Arrived" was tapped. */
  onFinish: () => void;
  viewedRide: RideRecord | null;
  /** Choosing a route: this panel over the map, in place of the turn banner. */
  routePanel?: ReactNode;
}

/** MapLibre takes its new size up to 50 ms after its box changes; routes are framed after that. */
const FIT_AFTER_RESIZE_MS = 80;

/** The live map, with the next turn over it. */
export function MapZone(props: MapZoneProps) {
  const { core, mode, followGps, onFollowGps, visible, mapShown, whereToShown, onOpen, onClose, onWhereTo, onFinish, viewedRide, routePanel } = props;
  const { fix, nav, trip } = core;
  const navMode = nav.status === 'navigating' || nav.status === 'rerouting';
  const zoneRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  /** Tells the map what the banner, the buttons or the route panel cover, so the rider and routes stay clear. */
  const measure = useCallback(() => {
    const zone = zoneRef.current;
    const panel = panelRef.current;
    if (zone && panel) {
      // Down the left in landscape, along the bottom in portrait (ridecore.css).
      const beside = window.matchMedia('(orientation: landscape)').matches;
      const bottom = beside ? 0 : Math.max(0, zone.clientHeight - panel.offsetTop);
      mapService.setTopInset(0);
      mapService.setBottomInset(bottom);
      mapService.setSideInset(beside ? panel.offsetLeft + panel.offsetWidth : 0);
      zone.style.setProperty('--tc-credit-inset', `${bottom}px`);
      return;
    }
    const head = headRef.current;
    const foot = footRef.current;
    mapService.setTopInset(head && head.offsetHeight > 0 ? head.offsetTop + head.offsetHeight : 0);
    let bottom = zone && foot && foot.offsetHeight > 0 ? Math.max(0, zone.clientHeight - foot.offsetTop) : 0;
    // On the dash the map is the whole screen, the speed and the trip floating over it
    // (ridecore.css). Upright they sit along the foot: the rider's arrow keeps above them.
    const cluster = zone?.parentElement;
    if (zone && cluster && zone.dataset.mode === 'dash' && zone.dataset.map !== 'off') {
      let lift = 0;
      if (!window.matchMedia('(orientation: landscape)').matches) {
        const dials = Array.from(cluster.querySelectorAll<HTMLElement>(':scope > .rc-speed, :scope > .rc-trip'));
        const zoneBox = zone.getBoundingClientRect();
        const dialsTop = dials.length ? Math.min(...dials.map((dial) => dial.getBoundingClientRect().top)) : zoneBox.bottom;
        bottom = Math.max(0, zoneBox.bottom - dialsTop);
        // Where to moves up to where the turn shows.
        if (foot && foot.offsetHeight > 0) {
          mapService.setTopInset(foot.offsetTop + foot.offsetHeight);
          // No turn: the rider keeps to the map's middle, so the map runs up past the
          // screen until its middle is the middle of the room between Where to and the
          // dials. A turn: the camera keeps the rider above the dials itself.
          const page = cluster.parentElement?.getBoundingClientRect();
          if (page) lift = Math.max(0, Math.round(page.top + page.bottom - foot.getBoundingClientRect().bottom - dialsTop));
        }
      }
      if (cluster.style.getPropertyValue('--rc-map-lift') !== `${lift}px`) cluster.style.setProperty('--rc-map-lift', `${lift}px`);
      mapService.setBottomInset(bottom);
      mapService.setSideInset(0);
      // The credit sits at the foot, clear of the dials and the page dots.
      zone.style.setProperty('--tc-credit-inset', '1rem');
      return;
    }
    mapService.setBottomInset(bottom);
    mapService.setSideInset(0);
    zone?.style.setProperty('--tc-credit-inset', `${bottom}px`);
  }, []);

  // Routes on offer: all of them in view, framed once the map has its size.
  const onOffer = nav.status === 'choosing' ? nav.alternatives : undefined;
  const offerRef = useRef(onOffer);
  const fitTimer = useRef<number>(undefined);
  useEffect(() => {
    offerRef.current = onOffer;
  });

  const fitOffer = useCallback(() => {
    window.clearTimeout(fitTimer.current);
    fitTimer.current = window.setTimeout(() => {
      const routes = offerRef.current;
      if (!routes || routes.length === 0) return;
      measure();
      mapService.fitRoute(routes.flatMap((route) => route.coordinates));
    }, FIT_AFTER_RESIZE_MS);
  }, [measure]);

  useEffect(() => () => window.clearTimeout(fitTimer.current), []);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      measure();
      // The map changed size under the routes on offer (the panel opening, the phone turning).
      if (offerRef.current) fitOffer();
    });
    // The dials over the map come and go (Settings → On the dash, the trip's faces).
    const cluster = zoneRef.current?.parentElement;
    const watch = () => {
      observer.disconnect();
      const overlays = cluster ? Array.from(cluster.querySelectorAll<HTMLElement>(':scope > .rc-speed, :scope > .rc-trip')) : [];
      for (const el of [zoneRef.current, headRef.current, footRef.current, panelRef.current, ...overlays]) if (el) observer.observe(el);
      measure();
    };
    const children = new MutationObserver(watch);
    if (cluster) children.observe(cluster, { childList: true });
    watch();
    return () => {
      observer.disconnect();
      children.disconnect();
    };
  }, [measure, fitOffer, nav.status, mode]);

  // The camera stops following while routes are on offer.
  useEffect(() => {
    if (!onOffer || onOffer.length === 0) return;
    onFollowGps(false);
    fitOffer();
  }, [onOffer, fitOffer, onFollowGps]);

  // The dash's map zooms with speed as navigation's does; looking around, the rider zooms.
  useEffect(() => {
    mapService.setFollowZoomBySpeed(mode === 'dash');
  }, [mode]);

  const recenter = () => {
    if (!fix) return;
    onFollowGps(true);
    if (navMode) mapService.resumeNavigationFollow();
    else mapService.centerOn([fix.longitude, fix.latitude]);
  };

  const instruction = nav.currentInstruction;
  const underway = (nav.status === 'navigating' || nav.status === 'rerouting' || nav.status === 'paused') && instruction;
  const arrived = nav.status === 'arrived';

  let banner: { glyph?: ReturnType<typeof maneuverKind>; title: string; text?: string } | null = null;
  if (underway) {
    banner = {
      glyph: maneuverKind(instruction),
      title: nav.distanceToNextManeuverMeters != null ? formatManeuverDistance(nav.distanceToNextManeuverMeters) : '—',
      text: nav.status === 'rerouting' ? 'Finding a new route' : nav.status === 'paused' ? 'Paused' : instruction.text,
    };
  } else if (arrived) {
    banner = { glyph: 'arrive', title: 'Arrived', text: `${trip.destination?.name ? `${trip.destination.name} · ` : ''}tap to finish` };
  }

  // Under the turn, while riding the route: up onto the flyover or along the road below
  // it, and a traffic signal coming up. Not while a new route is found: that turn may go.
  const following = underway && nav.status === 'navigating';
  const structure = following ? structureSign(instruction) : null;
  const signal = following ? nav.signalAhead : undefined;

  const bannerBody = banner ? (
    <>
      {banner.glyph ? <ManeuverGlyph kind={banner.glyph} /> : null}
      <div className="rc-banner-copy">
        <p className="rc-banner-title">{banner.title}</p>
        {banner.text ? <p className="rc-banner-text">{banner.text}</p> : null}
        {structure || signal ? (
          <p className="rc-banner-signs">
            {structure ? (
              <span className="rc-sign" data-kind="structure" data-action={structure.action}>
                <StructureGlyph sign={structure} />
                <span>{structure.label}</span>
              </span>
            ) : null}
            {signal ? (
              <span className="rc-sign" data-kind="signal" data-at-turn={signal.atManeuver ? 'true' : undefined}>
                <SignalGlyph />
                <span>{signalWarningLabel(signal)}</span>
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </>
  ) : null;

  return (
    <section
      ref={zoneRef}
      className="rc-zone"
      data-mode={mode}
      data-map={mode === 'dash' && !mapShown ? 'off' : undefined}
      aria-label="Map"
      onClick={mode === 'dash' ? onOpen : undefined}
    >
      <MapView
        fix={fix}
        visible={visible}
        followGps={followGps}
        navigating={navMode}
        routeMatch={nav.offRoute ? undefined : nav.matched}
        onFollowBreak={() => onFollowGps(false)}
        onRoutePick={(index) => {
          if (nav.status === 'choosing') navigationService.selectAlternative(index);
        }}
      />

      {routePanel ? (
        <div ref={panelRef} className="rc-zone-panel">
          {routePanel}
        </div>
      ) : (
        <>
          <div ref={headRef} className="rc-zone-head">
            {mode === 'map' ? (
              <button type="button" className="rc-zone-chip" onClick={onClose}>
                <CloseIcon /> {viewedRide?.name ?? 'Map'}
              </button>
            ) : null}
            {banner && arrived ? (
              <button
                type="button"
                className="rc-banner"
                data-glyph="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onFinish();
                }}
              >
                {bannerBody}
              </button>
            ) : banner ? (
              <div className="rc-banner" data-glyph={banner.glyph ? 'true' : undefined}>
                {bannerBody}
              </div>
            ) : null}
          </div>

          <div ref={footRef} className="rc-zone-foot">
            {mode === 'dash' && whereToShown && nav.status === 'idle' ? (
              <button
                type="button"
                className="rc-whereto"
                onClick={(e) => {
                  e.stopPropagation();
                  onWhereTo();
                }}
              >
                <SearchIcon /> Where to?
              </button>
            ) : null}
          </div>

          {mode === 'map' && !followGps && fix ? (
            <button type="button" className="rc-zone-recenter" aria-label="Back to me" onClick={recenter}>
              <LocateIcon />
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

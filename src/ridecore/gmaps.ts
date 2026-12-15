import type { Coordinate } from './engine';

/**
 * Google Maps links, shared to RIDECORE from Google Maps (its Share button) or pasted
 * into Go's search: where they go, and through where.
 *
 * Google Maps shares a short link (maps.app.goo.gl/…); the phone follows it to the
 * long one (device.resolveLink), which this reads. The long ones come as:
 * - /maps/dir/<from>/<stop>/…/<to>/@…/data=…  directions: the stops in order, each a
 *   name or "lat,lng"; the named ones' coordinates are in data, as !1d<lng>!2d<lat>.
 * - /maps/place/<name>/@…/data=…!3d<lat>!4d<lng>  a place.
 * - /maps/search/<query>/@lat,lng,…  a search; its query may be "lat,lng".
 * - /maps?q=…, ?daddr=…, ?ll=…, /maps/dir/?api=1&destination=…&waypoints=a|b
 * - /maps/@lat,lng,17z  a spot on the map.
 * - geo:lat,lng?q=…
 * The start is left out: a ride starts where the rider is.
 */

/** A place in a link: its name, and where it is when the link says. */
export interface LinkPlace {
  name: string;
  /** The rest of the address, after the name. */
  subtitle?: string;
  coordinate?: Coordinate;
}

export interface MapsRoute {
  destination: LinkPlace;
  /** Stops on the way, in order. */
  via: LinkPlace[];
}

const LINK = /(?:https?:\/\/[^\s<>"]+|geo:[^\s<>"]+)/gi;
const MAPS_HOST = /^(?:(?:www|maps)\.)?google\.[a-z.]+$/i;
const SHORT_HOST = /^(?:maps\.app\.goo\.gl|goo\.gl|g\.co)$/i;
const LAT_LNG = /^\s*(?:loc:)?\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** The Google Maps link in some shared text ("Place\nAddress\nhttps://maps.app.goo.gl/…"). */
export function findMapsLink(text: string): string | null {
  for (const match of text.matchAll(LINK)) {
    const link = trimEnd(match[0]);
    if (link.toLowerCase().startsWith('geo:')) return link;
    const url = parse(link);
    if (url && (isShortLink(link) || isLongLink(url))) return link;
  }
  return null;
}

/** A sentence's full stop after a link isn't the link's; a closing bracket is, if it opened one. */
function trimEnd(link: string): string {
  let end = link.replace(/[,.;!?]+$/, '');
  while (end.endsWith(')') && end.split('(').length <= end.split(')').length - 1) end = end.slice(0, -1).replace(/[,.;!?]+$/, '');
  return end;
}

/** A short link, to be followed to the long one first. */
export function isShortLink(link: string): boolean {
  const url = parse(link);
  if (!url || !SHORT_HOST.test(url.hostname)) return false;
  // goo.gl's own short links only lead to Maps under /maps.
  return url.hostname.toLowerCase() !== 'goo.gl' || url.pathname.startsWith('/maps');
}

function isLongLink(url: URL): boolean {
  if (/^consent\.google\./i.test(url.hostname)) return true;
  if (!MAPS_HOST.test(url.hostname)) return false;
  return url.hostname.toLowerCase().startsWith('maps.') || url.pathname.startsWith('/maps');
}

function parse(link: string): URL | null {
  try {
    return new URL(link);
  } catch {
    return null;
  }
}

/** A long Google Maps link (or geo: link) → where to and through where, or null. */
export function readMapsLink(link: string): MapsRoute | null {
  if (link.toLowerCase().startsWith('geo:')) return readGeo(link);
  let url = parse(link);
  // Outside India Google may ask about cookies first; the link is kept in `continue`.
  if (url && /^consent\.google\./i.test(url.hostname)) url = parse(url.searchParams.get('continue') ?? '');
  if (!url || !isLongLink(url)) return null;
  const params = url.searchParams;

  // The Maps URLs API: ?api=1&destination=…&waypoints=a|b
  const destination = params.get('destination') ?? params.get('daddr');
  if (destination) {
    // daddr may hold the stops too: "A to:B to:C".
    const parts = destination.split(/\s+to:/);
    const waypoints = params.get('waypoints')?.split('|') ?? [];
    const names = [...waypoints, ...parts].map((part) => part.trim()).filter(Boolean);
    return route(names.map((name) => place(name)));
  }

  // A start left empty stays ("/dir//To"); the slash at the end goes.
  const segments = url.pathname.replace(/\/+$/, '').split('/').map(decodeSegment);
  const at = segments.indexOf('maps');
  const kind = segments[at + 1] ?? '';
  const rest = segments.slice(at + 2);
  const view = atView(rest) ?? viewOf(params.get('ll') ?? params.get('sll'));
  const data = rest.find((segment) => segment.startsWith('data='));
  const named = rest.filter((segment) => !segment.startsWith('@') && !segment.startsWith('data='));

  if (kind === 'dir') {
    // The first is the start: left out, the ride starts where the rider is.
    const pairs = dataPairs(data, '1d', '2d', true);
    const stops = named.map((name) => place(name));
    const needing = stops.filter((stop) => !stop.coordinate && stop.name);
    if (pairs.length === needing.length) needing.forEach((stop, index) => (stop.coordinate = pairs[index]));
    return route(stops.slice(1).filter((stop) => stop.name || stop.coordinate));
  }

  if (kind === 'place' || kind === 'search') {
    const name = named[0];
    if (!name) return null;
    const exact = dataPairs(data, '3d', '4d', false).at(-1);
    const found = place(name);
    found.coordinate ??= exact ?? (kind === 'place' ? view : undefined);
    return route([found]);
  }

  const query = params.get('q') ?? params.get('query');
  if (query) {
    const found = place(query);
    return route([found]);
  }
  if (kind.startsWith('@')) {
    const spot = viewOf(kind.slice(1));
    return spot ? route([{ name: 'Pinned place', coordinate: spot }]) : null;
  }
  return view ? route([{ name: 'Pinned place', coordinate: view }]) : null;
}

function route(stops: LinkPlace[]): MapsRoute | null {
  const destination = stops.at(-1);
  return destination ? { destination, via: stops.slice(0, -1) } : null;
}

/** "geo:12.97,77.59?q=12.97,77.59(MG Road)" or "geo:0,0?q=MG Road". */
function readGeo(link: string): MapsRoute | null {
  const [path, query = ''] = link.slice(4).split('?');
  const q = new URLSearchParams(query).get('q');
  const label = q?.match(/\(([^)]+)\)\s*$/)?.[1];
  const spot = coordinateOf(q?.replace(/\([^)]*\)\s*$/, '') ?? '') ?? coordinateOf(path ?? '');
  if (spot && !(spot[0] === 0 && spot[1] === 0)) return route([{ name: label ?? 'Pinned place', coordinate: spot }]);
  return q ? route([place(q)]) : null;
}

/** A name or "lat,lng" → a place: the name split at its first comma into name and address. */
function place(text: string): LinkPlace {
  const coordinate = coordinateOf(text);
  if (coordinate) return { name: 'Pinned place', coordinate };
  const [name = '', ...rest] = text.split(',').map((part) => part.trim());
  const subtitle = rest.filter(Boolean).join(', ');
  return subtitle ? { name, subtitle } : { name };
}

/** "lat,lng" → [lng, lat], when it's a real place. */
function coordinateOf(text: string): Coordinate | undefined {
  const match = text.match(LAT_LNG);
  if (!match) return undefined;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lng, lat] : undefined;
}

/** "@12.97,77.59,15z" among the path's parts: the map's middle. */
function atView(segments: string[]): Coordinate | undefined {
  const view = segments.find((segment) => segment.startsWith('@'));
  return view ? viewOf(view.slice(1)) : undefined;
}

function viewOf(text: string | null): Coordinate | undefined {
  if (!text) return undefined;
  const [lat, lng] = text.split(',');
  return lat && lng ? coordinateOf(`${lat},${lng}`) : undefined;
}

/**
 * Coordinates in Maps' data string, in order: "!1d<lng>!2d<lat>" for a route's named
 * stops, "!3d<lat>!4d<lng>" for a place.
 */
function dataPairs(data: string | undefined, first: string, second: string, lngFirst: boolean): Coordinate[] {
  if (!data) return [];
  const pattern = new RegExp(`!${first}(-?\\d+(?:\\.\\d+)?)!${second}(-?\\d+(?:\\.\\d+)?)`, 'g');
  const pairs: Coordinate[] = [];
  for (const match of data.matchAll(pattern)) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const [lng, lat] = lngFirst ? [a, b] : [b, a];
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) pairs.push([lng, lat]);
  }
  return pairs;
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment.replace(/\+/g, ' ')).trim();
  } catch {
    return segment.replace(/\+/g, ' ').trim();
  }
}

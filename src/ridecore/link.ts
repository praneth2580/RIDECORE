import { createTripStop, searchPlaces, type Coordinate, type TripStop } from './engine';
import { device } from './device';
import { findMapsLink, isShortLink, readMapsLink, type LinkPlace } from './gmaps';

/** A Google Maps link read: where it goes, through where, ready to ride or save. */
export interface SharedRoute {
  destination: TripStop;
  via: TripStop[];
}

/**
 * Text shared or pasted → the route in its Google Maps link. A short link is followed
 * first (on the phone); places the link only names are searched, nearest first.
 * Throws with a message for the rider when it can't.
 */
export async function readShared(text: string, near: Coordinate | null): Promise<SharedRoute> {
  const link = findMapsLink(text);
  if (!link) throw new Error("That's not a Google Maps link");
  const long = isShortLink(link) ? (await device.resolveLink({ url: link })).url : link;
  const route = readMapsLink(long);
  if (!route) throw new Error("Couldn't read where that link goes");
  const [destination, ...via] = await Promise.all(
    [route.destination, ...route.via].map((place, index) => stopOf(place, index === 0 ? 'destination' : 'manual', near)),
  );
  return { destination: destination!, via };
}

async function stopOf(place: LinkPlace, kind: 'destination' | 'manual', near: Coordinate | null): Promise<TripStop> {
  const coordinate = place.coordinate ?? (await find(place, near));
  return createTripStop(kind, coordinate, place.name, place.subtitle);
}

/** A place the link only names: the best match for its name and address. */
async function find(place: LinkPlace, near: Coordinate | null): Promise<Coordinate> {
  const asked = place.subtitle ? `${place.name}, ${place.subtitle}` : place.name;
  const hits = await searchPlaces(asked, near).catch(() => {
    throw new Error(`Finding ${place.name} needs a connection`);
  });
  const best = hits[0];
  if (!best) throw new Error(`Couldn't find ${place.name}`);
  return best.coordinate;
}

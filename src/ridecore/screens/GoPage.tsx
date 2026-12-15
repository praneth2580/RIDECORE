import { useCallback, useEffect, useImperativeHandle, useRef, useState, type FormEvent, type MouseEvent, type Ref } from 'react';
import {
  formatDuration,
  formatKm,
  routeLibrary,
  searchPlaces,
  type GpsFix,
  type PlaceHit,
  type SavedRoute,
  type TripStop,
} from '../engine';
import { Empty } from '../components/Empty';
import { Key } from '../components/Key';
import { Page } from '../components/Page';
import { CheckIcon, CloseIcon, EditIcon, PinIcon, RecentIcon, SearchIcon } from '../components/Icons';
import { Locked } from '../components/Locked';
import { useIsRiding } from '../riding';
import { TrackThumb } from '../components/TrackThumb';
import { forgetPlace, loadRecentPlaces, rememberPlace, stopFor, type RecentPlace } from '../recent';
import { findMapsLink } from '../gmaps';

export interface GoPageHandle {
  /** Closes the search: the field emptied, the results gone, the pages free again. */
  clear(): void;
}

interface GoPageProps {
  /** Results near here come first. */
  near: GpsFix | null;
  /**
   * Searching, from the tap in the field until the search is closed. The page then holds
   * still (the pager keeps to it) and its results scroll inside it, so reaching the end
   * of them never carries on to the next page.
   */
  searching: boolean;
  onSearching: (searching: boolean) => void;
  /** In view: the saved trips are read again, in case one was added. */
  active: boolean;
  /** Changes to put the cursor in the search, as "Where to?" on the dash does. */
  focusSearch: number;
  onPick: (stop: TripStop) => void;
  onRideTrip: (route: SavedRoute) => void;
  /** A Google Maps link pasted into the search: read and offered (LinkOffer). */
  onLink: (text: string) => void;
  ref?: Ref<GoPageHandle>;
}

/** The pager waits this long for the page to arrive before the keyboard opens. */
const FOCUS_AFTER_MS = 450;
/** Riding: the last few places, one tap each, and nothing else. */
const PLACES_RIDING = 4;

/**
 * Where to ride. Typing on a mounted phone is slow, so what was ridden to before comes
 * first, one tap each: recent places as keys (Edit, then a tap, forgets one), saved
 * trips as cards. Or search a place (the keyboard's search key; OpenStreetMap's
 * Nominatim, so it needs a connection). Riding, only the last few places: search and
 * the trips wait for a stop.
 */
export function GoPage({ near, searching, onSearching, active, focusSearch, onPick, onRideTrip, onLink, ref }: GoPageProps) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [searched, setSearched] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trips, setTrips] = useState<SavedRoute[]>([]);
  // Read again each time the page comes into view (a shared link can add one).
  const [recent, setRecent] = useState<RecentPlace[]>(loadRecentPlaces);
  const [editMode, setEditing] = useState(false);
  const riding = useIsRiding();
  const editing = editMode && recent.length > 0;
  const token = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    // A place saved from a shared Google Maps link may have come in since.
    const reread = () => live && setRecent(loadRecentPlaces());
    routeLibrary
      .list()
      .then((list) => live && setTrips(list))
      .catch(() => undefined)
      .finally(reread);
    return () => {
      live = false;
    };
  }, [active]);

  useEffect(() => {
    if (focusSearch === 0) return;
    const id = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), FOCUS_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [focusSearch]);

  const clear = useCallback(() => {
    // A search still on its way is dropped.
    token.current += 1;
    setQuery('');
    setHits(null);
    setSearched('');
    setBusy(false);
    setError(null);
    inputRef.current?.blur();
    onSearching(false);
  }, [onSearching]);

  useImperativeHandle(ref, () => ({ clear }), [clear]);

  // Gone (a trip under way takes its place): no search left holding the pages.
  useEffect(() => () => onSearching(false), [onSearching]);

  const search = async (event: FormEvent) => {
    event.preventDefault();
    const asked = query.trim();
    if (asked.length < 2) return;
    // A Google Maps link pasted in: where it goes, not a search for its words.
    if (findMapsLink(asked)) {
      onLink(asked);
      return;
    }
    inputRef.current?.blur();
    // Only the latest search shows its results.
    const mine = ++token.current;
    setBusy(true);
    setError(null);
    try {
      const found = await searchPlaces(asked, near ? [near.longitude, near.latitude] : null);
      if (mine !== token.current) return;
      setHits(found);
      setSearched(asked);
    } catch (e) {
      if (mine === token.current) setError(e instanceof Error ? e.message : 'Search needs a connection');
    } finally {
      if (mine === token.current) setBusy(false);
    }
  };

  const go = (place: RecentPlace) => {
    setRecent(rememberPlace(place));
    onPick(stopFor(place));
  };

  // Editing, a tap forgets the place; a long press (Android's browser calls it a context
  // menu) still does too, for those who know it.
  const forget = (place: RecentPlace) => setRecent(forgetPlace(place));
  const held = (event: MouseEvent, place: RecentPlace) => {
    event.preventDefault();
    forget(place);
  };

  // Riding: the last places alone. A search left open (its keyboard closed) is there
  // again at the next stop.
  if (riding) {
    const places = recent.slice(0, PLACES_RIDING);
    return (
      <Page title="Where to">
        {places.length > 0 ? (
          <div className="rc-keys">
            {places.map((place) => (
              <Key key={`${place.name}@${place.coordinate.join(',')}`} icon={<RecentIcon />} label={place.name} state={place.subtitle?.split(',')[0]} onClick={() => go(place)} />
            ))}
          </div>
        ) : null}
        <Locked title="Stop to search" text={places.length > 0 ? 'Your last places stay here, one tap each.' : 'Places you ride to come here, one tap each.'} />
      </Page>
    );
  }

  const field = (
    <form className="rc-search-form" onSubmit={(e) => void search(e)}>
      <label className="rc-search">
        <SearchIcon />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // A Google Maps link pasted in goes straight to where it leads.
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (!findMapsLink(pasted)) return;
            e.preventDefault();
            onLink(pasted);
          }}
          onFocus={() => onSearching(true)}
          placeholder="Search, or paste a Maps link"
          enterKeyHint="search"
          aria-label="Place"
        />
      </label>
      {searching ? (
        <button type="button" className="rc-search-close" aria-label="Close search" onClick={clear}>
          <CloseIcon />
        </button>
      ) : null}
    </form>
  );

  return (
    <Page title="Where to" top={field} fill={searching}>
      {busy ? <p className="rc-note">Searching…</p> : null}
      {error ? <p className="rc-note" data-tone="error">{error}</p> : null}
      {!busy && hits && hits.length === 0 ? <p className="rc-note">Nothing found for “{searched}”</p> : null}
      {hits && hits.length > 0 ? (
        <ul className="rc-rows">
          {hits.map((hit) => (
            <li key={hit.id}>
              <button type="button" className="rc-row" onClick={() => go({ name: hit.name, subtitle: hit.subtitle, coordinate: hit.coordinate })}>
                <span className="rc-row-text">
                  <b>{hit.name}</b>
                  {hit.subtitle ? <small>{hit.subtitle}</small> : null}
                </span>
                {hit.distanceMeters != null ? <em>{formatKm(hit.distanceMeters)}</em> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {!hits && recent.length > 0 ? (
        <>
          <h3 className="rc-section">Again</h3>
          <div className="rc-keys" data-editing={editing ? 'true' : undefined}>
            {recent.map((place) => (
              <div key={`${place.name}@${place.coordinate.join(',')}`} className="rc-key-wrap" onContextMenu={(e) => held(e, place)}>
                <Key
                  icon={editing ? <CloseIcon /> : <RecentIcon />}
                  label={place.name}
                  state={editing ? 'Tap to forget' : place.subtitle?.split(',')[0]}
                  onClick={() => (editing ? forget(place) : go(place))}
                />
              </div>
            ))}
            <Key icon={editing ? <CheckIcon /> : <EditIcon />} label={editing ? 'Done' : 'Edit'} state={editing ? undefined : 'Forget a place'} onClick={() => setEditing(!editing)} />
          </div>
        </>
      ) : null}

      {!hits && trips.length > 0 ? (
        <>
          <h3 className="rc-section">Saved trips</h3>
          <ul className="rc-cards">
            {trips.map((route) => (
              <li key={route.id}>
                <button type="button" className="rc-card" onClick={() => onRideTrip(route)}>
                  <TrackThumb line={route.coordinates} />
                  <b>{route.name}</b>
                  <small>
                    {formatKm(route.distanceMeters)} · {formatDuration(route.durationSeconds)}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {!hits && !searching && recent.length === 0 && trips.length === 0 ? (
        <Empty icon={<PinIcon />} title="Search a place" text="Places you ride to come here, one tap to go again." />
      ) : null}
    </Page>
  );
}

import { useState } from 'react';
import { Key } from './Key';
import { CloseIcon, FlagIcon, MapIcon, StarIcon } from './Icons';
import type { SharedRoute } from '../link';

/** A Google Maps link being read, read, or not readable. */
export type LinkOfferState =
  | { state: 'reading' }
  | { state: 'ready'; route: SharedRoute }
  | { state: 'failed'; message: string };

interface LinkOfferProps {
  offer: LinkOfferState;
  /** Plan it: the routes on offer, Start among them. */
  onRide: (route: SharedRoute) => void;
  /** Keep it: a place among Go's, a route among the saved trips. Resolves once kept. */
  onSave: (route: SharedRoute) => Promise<void>;
  onClose: () => void;
}

/**
 * A place or a route shared from Google Maps (or pasted into Go), asking what to do with
 * it: ride there now, or keep it for later. Three keys, as a riding screen may have.
 */
export function LinkOffer({ offer, onRide, onSave, onClose }: LinkOfferProps) {
  const [saving, setSaving] = useState(false);
  const route = offer.state === 'ready' ? offer.route : null;
  const via = route?.via ?? [];
  const line =
    offer.state === 'reading'
      ? 'Reading the link…'
      : offer.state === 'failed'
        ? offer.message
        : via.length > 0
          ? `Through ${via.map((stop) => stop.name).join(', ')}`
          : offer.route.destination.notes;

  const save = () => {
    if (!route || saving) return;
    setSaving(true);
    void onSave(route).finally(() => setSaving(false));
  };

  return (
    <div className="rc-offer" role="dialog" aria-label="From Google Maps">
      <section className="rc-offer-card" data-tone={offer.state === 'failed' ? 'error' : undefined}>
        <p className="rc-offer-from">
          <MapIcon /> From Google Maps
        </p>
        <h2 className="rc-offer-title">{route ? route.destination.name : offer.state === 'reading' ? 'One moment' : 'Can’t ride this one'}</h2>
        {line ? <p className="rc-offer-line">{line}</p> : null}
        <div className="rc-keys">
          {route ? (
            <>
              <Key icon={<FlagIcon />} label="Ride there" state={via.length > 0 ? `${via.length + 1} stops` : 'Pick a route'} onClick={() => onRide(route)} />
              <Key
                icon={<StarIcon />}
                label="Save"
                state={saving ? 'Saving…' : via.length > 0 ? 'As a trip' : 'As a place'}
                onClick={save}
              />
            </>
          ) : null}
          <Key icon={<CloseIcon />} label={route ? 'Not now' : 'Close'} onClick={onClose} />
        </div>
      </section>
    </div>
  );
}

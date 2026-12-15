import { createContext, useContext, useEffect, useRef, useState } from 'react';

/**
 * Riding or stopped. Riding, the screens keep to what a glance can take: no typing, no
 * settings, no long lists (NHTSA's driver-distraction guidelines lock those out above
 * 5 mph). The two speeds apart keep it from flickering at a walking pace.
 */
export const MOVING_KMH = 8;
export const STOPPED_KMH = 5;
/** No speed for this long (GPS lost, parked indoors): taken as stopped, so nothing stays locked. */
export const UNKNOWN_RELEASE_MS = 30_000;

export interface RidingState {
  riding: boolean;
  /** When a speed was last known. */
  seenAt: number;
}

export const STOPPED: RidingState = { riding: false, seenAt: 0 };

/** The next state from a speed reading, km/h, or null when the speed isn't known. */
export function stepRiding(was: RidingState, kmh: number | null, now: number): RidingState {
  if (kmh == null) {
    return was.riding && now - was.seenAt > UNKNOWN_RELEASE_MS ? { riding: false, seenAt: was.seenAt } : was;
  }
  return { riding: was.riding ? kmh > STOPPED_KMH : kmh >= MOVING_KMH, seenAt: now };
}

/** Whether the bike is moving, from the speed as it comes in. Redraws only when that changes. */
export function useRiding(kmh: number | null, now: number): boolean {
  const state = useRef(STOPPED);
  const [riding, setRiding] = useState(false);
  useEffect(() => {
    state.current = stepRiding(state.current, kmh, now);
    setRiding(state.current.riding);
  }, [kmh, now]);
  return riding;
}

/** Riding or not, for any screen to keep to a glance while the bike moves. */
export const RidingContext = createContext(false);

export function useIsRiding(): boolean {
  return useContext(RidingContext);
}

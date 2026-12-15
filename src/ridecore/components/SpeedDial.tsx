/** The arc runs 270°, from bottom left round to bottom right. */
const SWEEP = 270;
const START = 135;

interface SpeedDialProps {
  /** km/h; null shows a dash. */
  speed: number | null;
  /** The speed the arc fills at. */
  max?: number;
  unit?: string;
}

/**
 * The speedometer: a thick arc over a quiet track, the speed filling the ring, big enough
 * to read without looking for it (about 19 mm tall on a phone in landscape).
 */
export function SpeedDial({ speed, max = 160, unit = 'km/h' }: SpeedDialProps) {
  const fraction = speed == null ? 0 : Math.min(1, speed / max);
  const shown = speed == null ? null : Math.round(speed);

  return (
    <div
      className="rc-dial"
      data-wide={shown != null && shown >= 100 ? 'true' : undefined}
      role="img"
      aria-label={shown == null ? 'Speed unknown' : `${shown} ${unit}`}
    >
      <svg viewBox="-100 -100 200 200" aria-hidden>
        {/* pathLength 1: the dash is the share of a full turn the arc covers. */}
        <circle className="rc-dial-track" r="89" pathLength={1} strokeDasharray={`${SWEEP / 360} 1`} transform={`rotate(${START})`} />
        {fraction > 0 ? (
          <circle
            className="rc-dial-arc"
            r="89"
            pathLength={1}
            strokeDasharray={`${(SWEEP / 360) * fraction} 1`}
            transform={`rotate(${START})`}
          />
        ) : null}
      </svg>
      <div className="rc-dial-readout">
        <span className="rc-dial-value">{shown ?? '–'}</span>
        <span className="rc-dial-unit">{unit}</span>
      </div>
    </div>
  );
}

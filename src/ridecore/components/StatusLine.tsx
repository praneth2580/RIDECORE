import { formatKm } from '../engine';
import type { RideCoreState } from '../app/useRideCore';
import type { Battery } from '../app/useBattery';
import type { DashShows } from '../dash';
import type { PhoneHeadset } from '../device';
import { clock, compassPoint, type GpsState } from '../format';
import type { NetworkMark } from '../status';
import { RAIN_WARN_CHANCE, type Weather } from '../weather';
import { RainIcon, WeatherIcon } from './Icons';
import { BatteryMark, GpsMark, HeadsetMark, NetworkMarkView } from './StatusMarks';

interface StatusLineProps {
  core: RideCoreState;
  battery: Battery | null;
  /** What the rider chose to see. A ride being recorded always shows. */
  shows: DashShows;
  weather: Weather | null;
  network: NetworkMark | null;
  headset: PhoneHeadset | undefined;
  gps: GpsState;
}

/**
 * The device's top line, big enough to read riding: the time, heading and weather on the
 * left; a ride being recorded and the phone's state on the right, as a car's tell-tales.
 */
export function StatusLine({ core, battery, shows, weather, network, headset, gps }: StatusLineProps) {
  const { fix, compass, ride, now } = core;
  const heading = shows.heading ? (fix?.headingDegrees ?? compass?.headingDegrees ?? null) : null;

  return (
    <header className="rc-statusline">
      <span className="rc-statusline-left">
        {shows.clock ? <span className="rc-statusline-time">{clock(now)}</span> : null}
        {heading != null ? <span className="rc-statusline-heading">{compassPoint(heading)}</span> : null}
        {shows.topWeather && weather ? (
          <span className="rc-statusline-weather" aria-label={`${weather.label}, ${Math.round(weather.tempC)} degrees`}>
            <WeatherIcon kind={weather.kind} />
            <span>{Math.round(weather.tempC)}°</span>
            {weather.rainChance != null && weather.rainChance >= RAIN_WARN_CHANCE ? (
              <b className="rc-statusline-rain" aria-label={`Rain ${weather.rainChance}%`}>
                <RainIcon />
                {weather.rainChance}%
              </b>
            ) : null}
          </span>
        ) : null}
      </span>
      <span className="rc-statusline-right">
        {ride ? (
          <span className="rc-statusline-rec" data-state={ride.state}>
            <i aria-hidden /> REC {formatKm(ride.distanceMeters)}
          </span>
        ) : null}
        {shows.network && network ? <NetworkMarkView mark={network} /> : null}
        {shows.headset ? <HeadsetMark headset={headset} /> : null}
        {shows.gps ? <GpsMark state={gps} /> : null}
        {shows.battery && battery ? <BatteryMark battery={battery} /> : null}
      </span>
    </header>
  );
}

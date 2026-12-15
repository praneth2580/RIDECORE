import { formatArrivalTime, formatDuration, formatKm, formatManeuverDistance, maneuverKind, navigationService, structureSign } from '../engine';
import type { RideCoreState } from '../app/useRideCore';
import { CheckIcon, EndIcon, VoiceIcon, VoiceOffIcon } from '../components/Icons';
import { ManeuverGlyph } from '../components/ManeuverGlyph';
import { SignalGlyph, StructureGlyph } from '../components/RoadSigns';
import { Page } from '../components/Page';
import { HoldButton } from '../components/HoldButton';
import { useIsRiding } from '../riding';
import { upcomingTurns } from '../turns';

interface TripPageProps {
  core: RideCoreState;
  /** Where the trip goes. */
  title: string;
  voiceOn: boolean;
  onVoice: (on: boolean) => void;
  onEnd: () => void;
}

/** Turns listed: enough to see what's coming; riding, the next few, read in a glance. */
const TURNS_SHOWN = 8;
const TURNS_RIDING = 3;

/**
 * The trip under way, a swipe from the dash: the numbers big, as on the dash; two round
 * keys (voice; end, held); the turns ahead, the next three while riding. Side by side in
 * landscape.
 */
export function TripPage({ core, title, voiceOn, onVoice, onEnd }: TripPageProps) {
  const { nav, now } = core;
  const arrived = nav.status === 'arrived';
  const riding = useIsRiding();

  const seconds = nav.remainingDurationSeconds ?? 0;
  const route = navigationService.getActiveCalculatedRoute();
  const turns = arrived
    ? []
    : upcomingTurns(route?.instructions ?? [], nav.currentInstruction, nav.distanceToNextManeuverMeters, riding ? TURNS_RIDING : TURNS_SHOWN, route?.signals);

  return (
    <Page title="Trip" sub={title} fill>
      <div className="rc-tripview">
        <div className="rc-tripview-main">
          {arrived ? (
            <p className="rc-tripview-arrived">Arrived</p>
          ) : (
            <dl className="rc-readouts">
              <div>
                <dt>to go</dt>
                <dd>{formatDuration(seconds)}</dd>
              </div>
              <div>
                <dt>left</dt>
                <dd>{formatKm(nav.remainingDistanceMeters ?? 0)}</dd>
              </div>
              <div>
                <dt>arrive</dt>
                <dd>{formatArrivalTime(now + seconds * 1000)}</dd>
              </div>
            </dl>
          )}

          <div className="rc-actions">
            {arrived ? null : (
              <button
                type="button"
                className="rc-action"
                role="switch"
                aria-checked={voiceOn}
                data-on={voiceOn ? 'true' : undefined}
                onClick={() => onVoice(!voiceOn)}
              >
                <span>{voiceOn ? <VoiceIcon /> : <VoiceOffIcon />}</span>
                <b>{voiceOn ? 'Voice on' : 'Voice off'}</b>
              </button>
            )}
            {/* Arrived, one tap finishes; mid-ride, End is held for a second. */}
            {arrived ? (
              <button type="button" className="rc-action" data-tone="go" onClick={onEnd}>
                <span>
                  <CheckIcon />
                </span>
                <b>Finish</b>
              </button>
            ) : (
              <HoldButton tone="end" icon={<EndIcon />} label="End trip" onConfirm={onEnd} />
            )}
          </div>
        </div>

        {turns.length > 0 ? (
          <ol className="rc-turns" aria-label="Turns ahead">
            {turns.map(({ instruction, distanceMeters, signal }, index) => {
              const structure = structureSign(instruction);
              return (
                <li key={index} className="rc-turn">
                  <ManeuverGlyph kind={maneuverKind(instruction)} />
                  <span className="rc-row-text">
                    <b>{formatManeuverDistance(distanceMeters)}</b>
                    <small>{instruction.text}</small>
                  </span>
                  {/* At a flyover or underpass, which road; a signal at the junction. */}
                  {structure || signal ? (
                    <span className="rc-turn-signs" aria-label={[structure?.label, signal ? 'Signal at the turn' : null].filter(Boolean).join(', ')}>
                      {structure ? <StructureGlyph sign={structure} /> : null}
                      {signal ? <SignalGlyph /> : null}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
    </Page>
  );
}

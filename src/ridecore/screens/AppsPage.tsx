import { useState } from 'react';
import { PICKS_MAX, pickedApps, type PhoneApps } from '../apps';
import type { PhoneApp } from '../device';
import { AppIcon } from '../components/AppIcon';
import { Empty } from '../components/Empty';
import { CheckIcon, CloseIcon, EditIcon, GridIcon } from '../components/Icons';
import { Locked } from '../components/Locked';
import { useIsRiding } from '../riding';
import { Page } from '../components/Page';

interface AppsPageProps {
  phone: PhoneApps;
  onOpen: (app: PhoneApp) => void;
  /** Taken off this screen: tapped while editing, or held. */
  onHold: (app: PhoneApp) => void;
  /** On to every app, the drawer a swipe further up. */
  onAll: () => void;
  /** Back down to the dash, from the handle at the top. */
  onBack: () => void;
}

/**
 * The apps a ride needs (music, calls, messages…), a swipe up from the dash: the few
 * the rider picked from all the phone's apps, as big keys to hit with gloves on. Every
 * app is a swipe further, where Pick (or holding one) puts it here; Edit here takes one
 * off. Riding, other apps wait for a stop.
 */
export function AppsPage({ phone, onOpen, onHold, onAll, onBack }: AppsPageProps) {
  const { supported, apps } = phone;
  const picked = pickedApps(apps ?? [], phone.picks);
  const [editMode, setEditing] = useState(false);
  const riding = useIsRiding();
  const editing = editMode && picked.length > 0;
  return (
    <Page title="Apps" fill handle={{ edge: 'top', onBack }}>
      {riding ? (
        <Locked title="Stop to open apps" text="Music, calls and the screens stay on the handlebar." />
      ) : !supported ? (
        <Empty icon={<GridIcon />} title="On the phone only" text="As the phone's home screen, RIDECORE lists its apps here to open them." />
      ) : !apps ? (
        <p className="rc-note">Loading apps…</p>
      ) : (
        <div className="rc-picks-screen">
          <ul className="rc-picks" data-editing={editing ? 'true' : undefined}>
            {picked.map((app) => (
              <li key={app.packageName}>
                <button
                  type="button"
                  className="rc-pick"
                  aria-label={editing ? `Take ${app.label} off` : undefined}
                  onClick={() => (editing ? onHold(app) : onOpen(app))}
                  onContextMenu={(event) => {
                    // A long press: Android's browser calls it a context menu.
                    event.preventDefault();
                    onHold(app);
                  }}
                >
                  <AppIcon app={app} />
                  <span>{app.label}</span>
                  {editing ? (
                    <em className="rc-pick-off" aria-hidden>
                      <CloseIcon />
                    </em>
                  ) : null}
                </button>
              </li>
            ))}
            {picked.length > 0 ? (
              <li>
                <button type="button" className="rc-pick" data-add="true" onClick={() => setEditing(!editing)}>
                  <i aria-hidden>{editing ? <CheckIcon /> : <EditIcon />}</i>
                  <span>{editing ? 'Done' : 'Edit'}</span>
                </button>
              </li>
            ) : null}
            {!editing && picked.length < PICKS_MAX ? (
              <li>
                <button type="button" className="rc-pick" data-add="true" onClick={onAll}>
                  <i aria-hidden>
                    <GridIcon />
                  </i>
                  <span>All apps</span>
                </button>
              </li>
            ) : null}
          </ul>
          <p className="rc-note" data-center>
            {editing
              ? 'Tap an app to take it off'
              : picked.length > 0
                ? 'Swipe up for all apps'
                : `Swipe up for all apps, and pick the ones you ride with (up to ${PICKS_MAX})`}
          </p>
        </div>
      )}
    </Page>
  );
}

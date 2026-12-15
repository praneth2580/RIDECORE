import type { ReactNode } from 'react';
import { LockIcon } from './Icons';

interface LockedProps {
  /** What waits for a stop, in a few words: "Stop to change settings". */
  title: string;
  /** What's still here while riding. */
  text?: string;
  /** The keys that stay while riding, if any. */
  children?: ReactNode;
}

/**
 * A screen kept for a stop while the bike moves: typing, settings and long lists ask
 * for more than a glance (NHTSA's guidelines lock them out above 5 mph). It opens again
 * on its own once stopped (riding.ts).
 */
export function Locked({ title, text, children }: LockedProps) {
  return (
    <div className="rc-locked" role="status">
      <p className="rc-locked-title">
        <LockIcon />
        {title}
      </p>
      {text ? <p className="rc-locked-text">{text}</p> : null}
      {children ? <div className="rc-keys rc-locked-keys">{children}</div> : null}
    </div>
  );
}

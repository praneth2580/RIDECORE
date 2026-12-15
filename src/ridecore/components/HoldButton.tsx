import { useEffect, useRef, useState, type ReactNode } from 'react';

/** How long a press must last. A bump in the road can't hold a key this long. */
export const HOLD_MS = 1000;
/** Pressed from the handlebar (no finger to hold): a second press within this long confirms. */
const AGAIN_MS = 3000;

interface HoldButtonProps {
  className?: string;
  /** "end" lights it red, "go" lime. */
  tone?: 'end' | 'go';
  icon: ReactNode;
  label: string;
  /** Under the word while nothing is pressed: "Hold". */
  hint?: string;
  onConfirm: () => void;
}

/**
 * A key for what can't be undone (end a trip, save or discard a ride): held for a second,
 * a bar filling as it's held, never done by one tap. From the handlebar's OK, which has
 * no hold to give, it asks for a second press instead.
 */
export function HoldButton({ className = 'rc-action', tone, icon, label, hint = 'Hold', onConfirm }: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const [again, setAgain] = useState(false);
  const timer = useRef(0);
  const confirm = useRef(onConfirm);

  useEffect(() => {
    confirm.current = onConfirm;
  });

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!again) return;
    const id = window.setTimeout(() => setAgain(false), AGAIN_MS);
    return () => window.clearTimeout(id);
  }, [again]);

  const start = () => {
    window.clearTimeout(timer.current);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      confirm.current();
    }, HOLD_MS);
  };

  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };

  return (
    <button
      type="button"
      className={className}
      data-tone={tone}
      data-hold="true"
      data-holding={holding ? 'true' : undefined}
      data-confirm={again ? 'true' : undefined}
      style={{ ['--rc-hold-ms' as string]: `${HOLD_MS}ms` }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => {
        // A tap with a finger does nothing; a press with no pointer (the handlebar's OK,
        // a keyboard) asks again, then confirms.
        if (event.detail !== 0) return;
        if (again) {
          setAgain(false);
          confirm.current();
        } else setAgain(true);
      }}
    >
      <span>{icon}</span>
      <b>{label}</b>
      <small>{again ? 'Press again' : holding ? 'Keep holding' : hint}</small>
      <i className="rc-hold-fill" aria-hidden />
    </button>
  );
}

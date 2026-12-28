/** The happy path a customer follows; other statuses (cancelled, rejected...) leave it. */
export const TRACK_STEPS = ['RECEIVED', 'CONFIRMED', 'PREPARING', 'ON_THE_WAY', 'DELIVERED'] as const;

export type StepState = 'done' | 'current' | 'upcoming';

export function trackSteps(status: string): { status: (typeof TRACK_STEPS)[number]; state: StepState }[] | null {
  const index = TRACK_STEPS.indexOf(status as (typeof TRACK_STEPS)[number]);
  if (index < 0) return null;
  return TRACK_STEPS.map((step, i) => ({ status: step, state: i < index || (i === index && step === 'DELIVERED') ? 'done' : i === index ? 'current' : 'upcoming' }));
}

/** Statuses that need a warning look instead of a progress track. */
export const isProblemStatus = (status: string): boolean => ['CANCELLED', 'REJECTED', 'DELIVERY_FAILED', 'RETURNED', 'REFUNDED'].includes(status);

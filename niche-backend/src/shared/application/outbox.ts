export interface OutboxEvent {
  id: string;
  type: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: Date;
  /** How many times it was claimed for dispatch; makes retried deliveries distinguishable. */
  attempts: number;
}

export interface FailedOutboxEvent {
  id: string;
  type: string;
  aggregateId: string;
  attempts: number;
  lastError: string | null;
  failedAt: Date;
  createdAt: Date;
}

export interface OutboxStats {
  pending: number;
  dispatched: number;
  failed: number;
  /** Age in seconds of the oldest event that is not processed yet; 0 when there is none. */
  oldestUnprocessedSeconds: number;
}

/**
 * Transactional outbox. `append` joins the transaction in progress, so an event exists if and only
 * if the data change it describes committed. A dispatcher later hands events to queues.
 * Lifecycle: pending -> dispatching -> dispatched -> processed | failed -> (retry) pending.
 */
export abstract class Outbox {
  abstract append(type: string, aggregateId: string, payload?: Record<string, unknown>): Promise<void>;
  abstract claimPending(limit: number, now: Date): Promise<OutboxEvent[]>;
  abstract markDispatched(ids: string[], now: Date): Promise<void>;
  /** Dispatch did not work: back to pending, not tried again before `retryAt`. */
  abstract release(ids: string[], retryAt: Date): Promise<void>;
  abstract markProcessed(ids: string[], now: Date): Promise<void>;
  abstract markFailed(ids: string[], reason: string, now: Date): Promise<void>;
  /** Re-queues events stuck in dispatching/dispatched (lost job) or failed (to try again after recovery). */
  abstract requeueStuck(staleBefore: Date, failedBefore: Date, now: Date): Promise<number>;
  /** Aggregate ids with an event of `type` created at or after `since`. */
  abstract aggregatesChangedSince(type: string, since: Date): Promise<string[]>;
  abstract stats(type: string, now: Date): Promise<OutboxStats>;
  abstract listFailed(skip: number, limit: number): Promise<{ items: FailedOutboxEvent[]; total: number }>;
  /** Puts failed events (all, or the given ids) back to pending. Only `failed` events move, so retrying is safe to repeat. */
  abstract retryFailed(ids: string[] | undefined, now: Date): Promise<number>;
  abstract purgeProcessed(before: Date): Promise<number>;
}

/** Hands events of the given types to a queue or other consumer. */
export abstract class OutboxPublisher {
  abstract readonly types: string[];
  /** Returns the ids it dispatched; the rest stay pending and are tried again. */
  abstract publish(events: OutboxEvent[]): Promise<string[]>;
}

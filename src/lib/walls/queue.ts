// Display Walls — saves that wait their turn.
//
// A field saves when it is left. On site, on a slow connection, a person tabs
// from Width to Height before Width's save has come back: the second save must
// WAIT, never be dropped. Each task runs after the one before it has settled,
// whatever its outcome, and hands its own outcome back to its caller.

export type SerialQueue = <T>(task: () => Promise<T>) => Promise<T>;

export function serialQueue(): SerialQueue {
  let tail: Promise<unknown> = Promise.resolve();
  return function run<T>(task: () => Promise<T>): Promise<T> {
    const mine = tail.then(task);
    // The line never breaks: a failure is its caller's to hear, not the next task's.
    tail = mine.catch(() => undefined);
    return mine;
  };
}

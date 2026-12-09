export type SelectionRequestTracker = {
  begin: () => number;
  isCurrent: (requestId: number) => boolean;
  cancel: () => void;
};

/**
 * Invalidates an in-flight photo selection when the user cancels or starts
 * another selection. This prevents a late async result from restoring a
 * photo after the user has removed it.
 */
export function createSelectionRequestTracker(): SelectionRequestTracker {
  let currentRequestId = 0;

  return {
    begin() {
      currentRequestId += 1;
      return currentRequestId;
    },
    isCurrent(requestId) {
      return requestId === currentRequestId;
    },
    cancel() {
      currentRequestId += 1;
    },
  };
}

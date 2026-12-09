export type SelectionRequestTracker = {
  begin: () => number;
  isCurrent: (requestId: number) => boolean;
  cancel: () => void;
};

/**
 * Invalidates an in-flight reader image validation when the user removes the
 * image, starts a newer selection, or leaves the reader.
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

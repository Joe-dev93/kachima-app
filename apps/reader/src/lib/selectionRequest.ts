export type SelectionRequestTracker = {
  begin: () => number;
  isCurrent: (requestId: number) => boolean;
  cancel: () => void;
};

/** Invalidates pending reader image validation when selection changes or the reader unmounts. */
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
};

import assert from "node:assert/strict";
import test from "node:test";
import { createSelectionRequestTracker } from "../src/lib/selectionRequest";

test("a newer reader image selection invalidates the previous request", () => {
  const tracker = createSelectionRequestTracker();
  const first = tracker.begin();
  const second = tracker.begin();

  assert.equal(tracker.isCurrent(first), false);
  assert.equal(tracker.isCurrent(second), true);
});

test("removing the image invalidates an in-flight validation", () => {
  const tracker = createSelectionRequestTracker();
  const request = tracker.begin();

  tracker.cancel();

  assert.equal(tracker.isCurrent(request), false);
});

test("leaving the reader invalidates an in-flight validation", () => {
  const tracker = createSelectionRequestTracker();
  const request = tracker.begin();

  tracker.cancel();

  assert.equal(tracker.isCurrent(request), false);
});

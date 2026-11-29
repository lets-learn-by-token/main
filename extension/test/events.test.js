import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_STATE_ID, LOG_VERSION, isSavable, makeCapture, makeQuizResult } from "../src/lib/events.js";

const now = new Date("2026-11-29T12:00:00Z");

test("isSavable: 공백만 아니면 받는다", () => {
  assert.equal(isSavable("apple"), true);
  assert.equal(isSavable("  a "), true);
  assert.equal(isSavable("   \n"), false);
  assert.equal(isSavable(""), false);
  assert.equal(isSavable(undefined), false);
});

test("makeCapture: 텍스트는 받은 그대로, 기본 상태로 저장", () => {
  const e = makeCapture({ text: "  give up, ", source: "browser:context-menu", now });
  assert.deepEqual(e, {
    v: LOG_VERSION,
    type: "capture",
    at: "2026-11-29T12:00:00.000Z",
    stateId: DEFAULT_STATE_ID,
    source: "browser:context-menu",
    text: "  give up, ",
  });
});

test("makeCapture: 빈 문맥 값은 버리고, 남는 게 없으면 context 를 두지 않는다", () => {
  const withCtx = makeCapture({ text: "x", source: "s", now, context: { url: "https://a", title: "", mediaTime: 0 } });
  assert.deepEqual(withCtx.context, { url: "https://a", mediaTime: 0 });

  const noCtx = makeCapture({ text: "x", source: "s", now, context: { title: "", url: undefined } });
  assert.equal("context" in noCtx, false);
});

test("makeQuizResult: 채점 못 한 경우 correct 는 null", () => {
  const e = makeQuizResult({ captureId: 3, kind: "interpret", quiz: {}, userAnswer: "a", correct: undefined, now });
  assert.equal(e.correct, null);
  assert.equal(e.type, "quiz_result");
  assert.equal(e.captureId, 3);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { QUIZ_KINDS, checkTypedAnswer, normalizeAnswer, pickCapture, pickKind, shuffleChoices } from "../src/lib/quiz-logic.js";

function seq(...values) {
  let i = 0;
  return () => values[i++ % values.length];
}

test("normalizeAnswer: 철자와 무관한 차이만 무시", () => {
  assert.equal(normalizeAnswer("  Give   Up. "), "give up");
  assert.equal(normalizeAnswer("“don’t”"), "don't");
  assert.equal(normalizeAnswer("食べる。"), "食べる");
});

test("checkTypedAnswer: 철자가 틀리면 오답", () => {
  assert.equal(checkTypedAnswer("recieve", ["receive"]), false);
  assert.equal(checkTypedAnswer("Receive", ["receive"]), true);
  assert.equal(checkTypedAnswer("colour", ["color", "colour"]), true);
  assert.equal(checkTypedAnswer("   ", ["a"]), false);
});

test("pickCapture: 다른 표현이 있으면 방금 낸 표현을 피한다", () => {
  const caps = [{ id: 1 }, { id: 2 }];
  for (let i = 0; i < 10; i++) assert.equal(pickCapture(caps, { avoidId: 1 }).id, 2);
  assert.equal(pickCapture([{ id: 1 }], { avoidId: 1 }).id, 1);
  assert.equal(pickCapture([], {}), undefined);
});

test("shuffleChoices: 섞은 뒤에도 정답 위치를 따라간다", () => {
  const choices = ["a", "b", "c", "d"];
  for (const rand of [Math.random, seq(0), seq(0.99), seq(0.3, 0.7, 0.1)]) {
    const out = shuffleChoices(choices, 2, rand);
    assert.equal(out.choices[out.correctIndex], "c");
    assert.deepEqual([...out.choices].sort(), choices);
  }
});

test("pickKind: 바로 전에 낸 유형은 피한다", () => {
  for (const last of QUIZ_KINDS) {
    for (const r of [0, 0.5, 0.99]) assert.notEqual(pickKind(last, () => r), last);
  }
  assert.ok(QUIZ_KINDS.includes(pickKind(undefined)));
});

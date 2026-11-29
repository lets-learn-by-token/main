// 원본 기록(log)에 쌓이는 이벤트를 만든다. 순수 함수만 둔다 (브라우저 API 없음).
//
// 기록은 추가만 하며 수정/삭제하지 않는다. 상태는 이 기록에서 만들어낸다.
// 형식을 바꿀 때는 LOG_VERSION 을 올리고, 읽는 쪽에서 이전 버전도 처리한다.

export const LOG_VERSION = 1;
export const DEFAULT_STATE_ID = "default";

/** 저장할 만한 텍스트인가. 입력은 관대하게: 공백만 아니면 무엇이든 받는다. */
export function isSavable(text) {
  return typeof text === "string" && text.trim().length > 0;
}

/**
 * 사용자가 명시적으로 저장한 표현.
 * text 는 받은 그대로 보관한다 (다듬는 일은 나중에 기록을 읽는 쪽에서 한다).
 * context 는 사용자가 문맥 수집에 동의했을 때만 넘어온다.
 */
export function makeCapture({ text, source, context, stateId = DEFAULT_STATE_ID, now = new Date() }) {
  const event = {
    v: LOG_VERSION,
    type: "capture",
    at: now.toISOString(),
    stateId,
    source,
    text,
  };
  const ctx = dropEmpty(context);
  if (ctx) event.context = ctx;
  return event;
}

/** 퀴즈 하나를 풀고 난 결과. correct 는 채점할 수 없었으면 null. */
export function makeQuizResult({
  captureId,
  stateId = DEFAULT_STATE_ID,
  kind,
  quiz,
  userAnswer,
  correct,
  feedback,
  model,
  now = new Date(),
}) {
  return {
    v: LOG_VERSION,
    type: "quiz_result",
    at: now.toISOString(),
    stateId,
    captureId,
    kind,
    quiz,
    userAnswer,
    correct: typeof correct === "boolean" ? correct : null,
    feedback: feedback ?? null,
    model: model ?? null,
  };
}

function dropEmpty(obj) {
  if (!obj || typeof obj !== "object") return undefined;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

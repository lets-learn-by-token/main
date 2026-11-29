// 퀴즈 출제/채점 중 LLM 이 필요 없는 부분. 순수 함수만 둔다.

export const QUIZ_KINDS = ["cloze", "meaning", "interpret", "translate"];

export const KIND_LABELS = {
  cloze: "빈칸 채우기",
  meaning: "뜻 맞추기",
  interpret: "문장 해석하기",
  translate: "문장 번역하기",
};

/** 로컬에서 채점하는 유형인가 (나머지는 LLM 이 채점한다). */
export function isLocallyGraded(kind) {
  return kind === "cloze" || kind === "meaning";
}

export function pickRandom(items, rand = Math.random) {
  if (!items.length) return undefined;
  return items[Math.floor(rand() * items.length)];
}

/** 다음에 낼 표현을 고른다. 지금은 랜덤이며, 방금 낸 표현은 (다른 게 있으면) 피한다. */
export function pickCapture(captures, { avoidId, rand = Math.random } = {}) {
  const pool = captures.length > 1 ? captures.filter((c) => c.id !== avoidId) : captures;
  return pickRandom(pool, rand);
}

/** 유형을 랜덤으로 고른다. 이 표현에 바로 전에 낸 유형은 (다른 게 있으면) 피한다. */
export function pickKind(lastKind, rand = Math.random) {
  return pickRandom(
    QUIZ_KINDS.filter((k) => k !== lastKind),
    rand,
  );
}

/** 문제의 본문 (중복 확인과 "이미 낸 문제" 목록에 쓴다). */
export function questionText(kind, quiz) {
  return kind === "meaning" ? quiz.question : quiz.sentence;
}

/** 배열을 섞은 새 배열을 돌려준다 (Fisher-Yates). */
export function shuffle(items, rand = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 뜻 맞추기 보기를 섞고, 섞인 뒤의 정답 위치를 돌려준다. */
export function shuffleChoices(choices, correctIndex, rand = Math.random) {
  const order = shuffle(
    choices.map((_, i) => i),
    rand,
  );
  return {
    choices: order.map((i) => choices[i]),
    correctIndex: order.indexOf(correctIndex),
  };
}

/**
 * 입력한 답 비교용 정규화. 철자는 엄격하게 보되, 철자와 무관한 차이는 무시한다:
 * 대소문자, 앞뒤 공백, 연속 공백, 앞뒤 문장부호/따옴표, 곡선 따옴표.
 */
export function normalizeAnswer(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s.,!?;:'"()\[\]«»「」『』、。！？]+|[\s.,!?;:'"()\[\]«»「」『』、。！？]+$/gu, "");
}

export function checkTypedAnswer(input, acceptedAnswers) {
  const got = normalizeAnswer(input);
  if (!got) return false;
  return acceptedAnswers.some((a) => normalizeAnswer(a) === got);
}

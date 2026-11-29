// 퀴즈 페이지: 열자마자 랜덤 유형의 퀴즈를 띄우고, 풀면 다음 문제로 넘어간다.
// 그만두고 싶으면 탭을 닫으면 된다. 기다림을 줄이려고 다음 문제를 미리 만들어 둔다.

// 같은 표현으로 낸 문제 중 LLM 에 "이미 낸 문제"로 넘길 최대 개수.
const MAX_PREVIOUS = 10;

import { appendEvent, eventsByType } from "./lib/db.js";
import { makeQuizResult } from "./lib/events.js";
import { generateQuiz, gradeAnswer } from "./lib/llm.js";
import {
  KIND_LABELS,
  checkTypedAnswer,
  isLocallyGraded,
  pickCapture,
  pickKind,
  questionText,
  shuffleChoices,
} from "./lib/quiz-logic.js";
import { getSettings } from "./lib/settings.js";

const $ = (id) => document.getElementById(id);

let current = null; // { capture, kind, quiz, settings }
let prefetched = null; // Promise
let answered = false;

async function makeItem(avoidId) {
  const settings = await getSettings();
  const captures = await eventsByType("capture");
  if (!captures.length) return { empty: true };
  const capture = pickCapture(captures, { avoidId });

  // 이 표현으로 이미 낸 문제: 기록된 것 + 지금 화면의 문제 (아직 기록 전일 수 있음. 중복은 아래에서 걸러진다).
  const previous = (await eventsByType("quiz_result"))
    .filter((r) => r.captureId === capture.id)
    .map((r) => ({ kind: r.kind, quiz: r.quiz }));
  if (current && current.capture.id === capture.id) previous.push({ kind: current.kind, quiz: current.quiz });

  const kind = pickKind(previous.at(-1)?.kind);
  const previousQuestions = [...new Set(previous.map((p) => questionText(p.kind, p.quiz)))].slice(-MAX_PREVIOUS);
  const quiz = await generateQuiz(settings, capture, kind, previousQuestions);
  if (kind === "meaning") Object.assign(quiz, shuffleChoices(quiz.choices, quiz.correctIndex));
  return { capture, kind, quiz, settings };
}

function prefetch() {
  prefetched = makeItem(current?.capture.id);
  prefetched.catch(() => {}); // 실패하면 next() 에서 다시 만든다.
}

async function next() {
  showStatus("퀴즈를 만드는 중…");
  const pending = prefetched ?? makeItem(current?.capture.id);
  prefetched = null;

  let item;
  try {
    item = await pending;
  } catch (err) {
    showStatus(err.message ?? String(err), { retry: true });
    return;
  }
  if (item.empty) {
    showStatus("아직 저장한 표현이 없습니다. 웹페이지에서 텍스트를 드래그한 뒤 우클릭 → \"저장\" (또는 Alt+Shift+S) 해 보세요.", {
      retry: true,
    });
    return;
  }
  current = item;
  render(item);
  prefetch();
}

function showStatus(text, { retry = false } = {}) {
  $("card").hidden = true;
  $("status").hidden = false;
  $("status-text").textContent = text;
  $("retry").hidden = !retry;
  $("kind").textContent = "";
}

function render({ kind, quiz }) {
  answered = false;
  $("status").hidden = true;
  $("card").hidden = false;
  $("result").hidden = true;
  $("kind").textContent = KIND_LABELS[kind];

  const instruction = {
    cloze: "빈칸에 들어갈 말을 쓰세요.",
    meaning: "알맞은 뜻을 고르세요.",
    interpret: "다음 문장을 해석하세요.",
    translate: "다음 문장을 번역하세요.",
  }[kind];
  $("instruction").textContent = instruction;
  $("prompt").textContent = kind === "meaning" ? quiz.question : quiz.sentence;

  $("hint").hidden = !(kind === "cloze" && quiz.hint);
  $("hint").textContent = kind === "cloze" ? `힌트: ${quiz.hint}` : "";

  const choices = $("choices");
  choices.replaceChildren();
  choices.hidden = kind !== "meaning";
  if (kind === "meaning") {
    quiz.choices.forEach((choice, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${i + 1}. ${choice}`;
      button.addEventListener("click", () => submit(i));
      choices.append(button);
    });
  }

  const typed = kind !== "meaning";
  $("answer-form").hidden = !typed;
  $("submit").disabled = false;
  const input = $("answer-input");
  const textarea = $("answer-text");
  input.hidden = kind !== "cloze";
  textarea.hidden = !(kind === "interpret" || kind === "translate");
  input.value = "";
  textarea.value = "";
  if (kind === "cloze") input.focus();
  else if (typed) textarea.focus();
}

async function submit(answer) {
  if (answered || !current) return;
  answered = true;
  const { capture, kind, quiz, settings } = current;

  let correct = null;
  let feedback = null;
  let correctAnswer;
  let userAnswer = answer;

  if (kind === "meaning") {
    correct = answer === quiz.correctIndex;
    correctAnswer = quiz.choices[quiz.correctIndex];
    userAnswer = quiz.choices[answer];
    [...$("choices").children].forEach((button, i) => {
      button.disabled = true;
      if (i === quiz.correctIndex) button.classList.add("correct");
      else if (i === answer) button.classList.add("wrong");
    });
  } else {
    $("submit").disabled = true;
    const blank = !String(answer).trim();
    if (kind === "cloze") {
      correct = !blank && checkTypedAnswer(answer, quiz.answers);
      correctAnswer = quiz.answers.join(" / ");
    } else {
      correctAnswer = quiz.modelAnswer;
      if (blank) {
        correct = false;
      } else {
        $("submit").textContent = "채점 중…";
        try {
          const grade = await gradeAnswer(settings, capture, kind, quiz, answer);
          correct = grade.correct;
          feedback = grade.feedback;
        } catch (err) {
          feedback = `채점하지 못했습니다: ${err.message ?? err}`;
        } finally {
          $("submit").textContent = "확인";
        }
      }
    }
  }

  showResult({ capture, quiz, kind, correct, correctAnswer, userAnswer, feedback });

  try {
    await appendEvent(
      makeQuizResult({
        captureId: capture.id,
        stateId: capture.stateId,
        kind,
        quiz,
        userAnswer,
        correct,
        feedback,
        model: settings.model,
      }),
    );
  } catch (err) {
    console.error("퀴즈 결과 기록 실패", err);
  }
}

function showResult({ capture, quiz, kind, correct, correctAnswer, userAnswer, feedback }) {
  const verdict = $("verdict");
  verdict.className = "verdict";
  if (correct === true) {
    verdict.textContent = "정답!";
    verdict.classList.add("good");
  } else if (correct === false) {
    verdict.textContent = "아쉬워요";
    verdict.classList.add("bad");
  } else {
    verdict.textContent = "채점 없음";
  }

  const showYours = kind !== "meaning" && String(userAnswer).trim();
  $("your-answer").hidden = !showYours;
  $("your-answer").textContent = showYours ? `내 답: ${userAnswer}` : "";
  $("correct-answer").textContent = `${kind === "cloze" ? "정답" : "예시 답"}: ${correctAnswer}`;
  $("feedback").hidden = !feedback;
  $("feedback").textContent = feedback ?? "";
  $("explanation").textContent = quiz.explanation;

  const source = $("source");
  source.replaceChildren();
  const ctx = capture.context ?? {};
  source.hidden = !(ctx.title || ctx.url);
  if (!source.hidden) {
    source.append("출처: ");
    const label = ctx.title || ctx.url;
    if (ctx.url && /^https?:/.test(ctx.url)) {
      const a = document.createElement("a");
      a.href = ctx.url;
      a.target = "_blank";
      a.rel = "noreferrer";
      a.textContent = label;
      source.append(a);
    } else {
      source.append(label);
    }
  }

  $("result").hidden = false;
  $("next").focus();
}

$("answer-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const kind = current?.kind;
  submit(kind === "cloze" ? $("answer-input").value : $("answer-text").value);
});

$("answer-text").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("answer-form").requestSubmit();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.isComposing || !current) return;
  if (!answered && current.kind === "meaning" && /^[1-9]$/.test(e.key)) {
    const i = Number(e.key) - 1;
    if (i < current.quiz.choices.length) submit(i);
  }
});

$("next").addEventListener("click", () => next());
$("retry").addEventListener("click", () => next());

next();

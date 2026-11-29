---
name: prototype
description: 첫 프로토타입(드래그 브라우저 확장 → 원본 기록 → 퀴즈 페이지)의 구현 선택과 그 이유
---

`high-level/system.md`의 "개발 순서"에 따른 가장 얇은 전체 흐름의 구현이다. 코드는 `extension/`에 있다.

## 형태: Chrome 확장 (Manifest V3) 하나

- 표현 저장, 원본 기록, 퀴즈 페이지를 **확장 하나**에 담는다. 퀴즈 페이지(`quiz.html`)와 설정 페이지(`options.html`)는 확장 안의 페이지다.
- 이유: 확장의 저장소와 일반 웹페이지의 저장소는 서로 다른 origin이라 공유되지 않는다. 퀴즈 페이지를 확장 안에 두면 서버 없이 같은 저장소를 쓸 수 있다 ("로컬, 서버 없음" 결정과 맞음).
- 툴바의 확장 아이콘을 누르면 퀴즈 페이지가 열린다.

## 표현 저장

- 우클릭 메뉴(`"선택한 텍스트" 저장`)와 단축키(`Alt+Shift+S`) 두 가지. 둘 다 사용자가 직접 누를 때만 저장한다 (명시적 저장).
- 저장은 서비스 워커에서 IndexedDB에 한 줄 추가하는 것으로 끝나며 LLM을 부르지 않는다 (입력은 즉시 끝나야 함). 결과는 아이콘 배지(`✓` / `!`)로만 알린다.
- 페이지에 스크립트를 넣는 것은 필요할 때만 한다: 단축키라 선택 텍스트를 모를 때, 또는 문맥 수집에 동의했을 때. 스크립트를 넣을 수 없는 페이지(chrome://, PDF 뷰어 등)에서는 우클릭 메뉴가 주는 선택 텍스트만으로 저장한다.
- **문맥 수집은 설정에서 동의(체크)해야만 켜지며 기본은 꺼짐.** 켜면 페이지 제목, URL, 선택 부분을 포함하는 블록의 주변 텍스트(앞뒤 약 300자), 페이지에 영상이 있으면 재생 시점(초)을 함께 저장한다.
- 텍스트는 받은 그대로 저장한다. 다듬기(무엇을 배우려 한 것인지 파악하기)는 퀴즈를 만들 때 LLM이 한다 (입력은 관대하게).

## 원본 기록

- 확장 origin의 IndexedDB `lets-learn` / object store `log` (자동 증가 `id`, `type` 인덱스). 확장 페이지와 서비스 워커가 같은 DB를 본다.
- 추가만 한다. 코드(`src/lib/db.js`)에 수정/삭제 함수를 두지 않는다.
- 이벤트 형식 (`src/lib/events.js`, `v: 1`):
  - `capture`: `{ v, type, at, stateId, source, text, context? }`. `source`는 `browser:context-menu` / `browser:shortcut`. `context`는 `{ surrounding?, url?, title?, mediaTime? }`.
  - `quiz_result`: `{ v, type, at, stateId, captureId, kind, quiz, userAnswer, correct, feedback, model }`. `correct`는 채점하지 못하면 `null`. 나중에 상태(`weight` 등)를 만들 재료가 되도록 문제 내용까지 그대로 남긴다.
- `stateId`는 지금은 항상 `default`.
- 형식을 바꿀 때는 `v`를 올리고 읽는 쪽에서 이전 버전도 처리한다.

## 설정

- `chrome.storage.local`: API 키, 모델, 모국어(기본 `한국어`), 문맥 수집 동의(기본 꺼짐). 원본 기록과 분리한다.

## 퀴즈

- 페이지를 열면 바로 퀴즈가 나오고, 답하면 결과와 "다음" 버튼(Enter)이 나온다. 탭을 닫으면 끝.
- 출제: 저장된 표현 중 랜덤 하나(방금 낸 것은 피함) × 랜덤 유형(그 표현에 바로 전에 낸 유형은 피함). 아직 원본에서 만들어지는 상태는 없다.
- 같은 문제 반복 방지: 그 표현으로 이미 낸 문제(기록된 것 + 지금 화면의 문제, 최근 10개)를 LLM에 넘겨 다른 문제를 만들게 한다. 문맥은 뜻을 정하는 데만 쓰고 문장을 그대로 베끼지 않게 한다. (같은 입력이면 LLM이 글자까지 같은 문제를 내는 일이 실제로 있었다.)
- 유형과 채점:
  - 빈칸 채우기: 직접 입력, **로컬 채점**. 대소문자·앞뒤 공백·문장부호·곡선 따옴표 차이만 무시하고 철자는 엄격하게 본다. LLM이 허용 답 목록을 준다.
  - 뜻 맞추기: 4지선다, 로컬 채점. LLM이 정답을 한쪽 위치에 몰아 두는 경향이 있어 보기는 로컬에서 섞는다.
  - 문장 해석하기 / 번역하기: 서술형, **LLM 채점** (정답 여부 + 피드백).
  - 빈 답으로 확인하면 "모르겠어요"로 처리한다 (오답, LLM 채점 생략).
- 기다림을 줄이기 위해 문제를 보여주는 동안 다음 문제를 미리 만든다.

## LLM

- Anthropic 공식 TypeScript SDK(`@anthropic-ai/sdk`)를 브라우저에서 직접 쓴다 (`dangerouslyAllowBrowser: true`). API 키는 사용자가 설정에 입력하며 이 브라우저 안에만 있다. 혼자 쓰는 로컬 앱이라 이 방식을 택했다. 남에게 배포할 때도 각자 자기 키를 넣는 방식이면 그대로 쓸 수 있다.
- 기본 모델 `claude-opus-5-5`, 설정에서 Sonnet 5.5 / Haiku 5.5로 바꿀 수 있다. `effort: medium`.
- 응답은 structured outputs(zod 스키마, `client.beta.messages.parse`)로 받아 형식을 보장한다.
- zod는 `z.config({ jitless: true })`로 쓴다. 기본 설정에서는 zod가 `new Function`을 시험해 보는데, 확장 페이지의 CSP가 이를 막아 콘솔에 경고가 뜬다.
- Opus 5.5 / Sonnet 5.5에서는 서버 측 refusal fallback(`fallbacks: "default"`)을 켠다.
- 프롬프트에서 저장된 텍스트와 문맥은 웹페이지에서 온 데이터일 뿐 지시가 아니라고 명시한다.

## 빌드

- esbuild로 `src/`의 세 진입점(`background.js`, `quiz.js`, `options.js`)을 번들하고 `static/`을 복사해 `dist/`를 만든다. 크롬에는 `dist/`를 로드한다.
- 순수 로직(`events.js`, `quiz-logic.js`)은 `node --test`로 테스트한다. 브라우저 API(IndexedDB, `chrome.*`)를 쓰는 부분과 LLM 호출은 단위 테스트 대상이 아니다.

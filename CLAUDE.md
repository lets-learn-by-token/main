# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 현재 상태

첫 프로토타입(드래그 브라우저 확장 → 원본 기록 → 퀴즈 페이지)이 `extension/`에 있다. 구현 선택과 그 이유는 `design/low-level/prototype.md`에 있다. 진행 중인 작업과 나중으로 미룬 기능은 `todo.md`에 있다.

## 명령어

모두 `extension/`에서 실행한다. Node.js는 WSL 안의 nvm으로 설치되어 있으며, 셸에 nvm이 로드되지 않았다면 먼저 `export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"`를 실행한다 (PATH에 잡히는 Windows 쪽 `npm`을 쓰지 않도록).

- `npm install`: 의존성 설치
- `npm run build`: `dist/`로 빌드 (`npm run watch`: 변경 시 다시 빌드)
- `npm test`: 단위 테스트 (`node --test test/`). 한 파일만: `node --test test/quiz-logic.test.js`, 한 테스트만: `node --test --test-name-pattern="<이름 일부>" test/`
- 크롬에서 확인: `chrome://extensions` → 개발자 모드 → "압축해제된 확장 프로그램 로드" → `extension/dist/`. 다시 빌드한 뒤에는 확장 카드에서 새로고침한다.

## 코드 구조 (`extension/`)

- `src/background.js`: 서비스 워커. 우클릭 메뉴/단축키로 표현을 저장하고, 아이콘을 누르면 퀴즈 페이지를 연다. 여기서는 LLM을 부르지 않는다 (저장은 즉시 끝나야 함).
- `src/quiz.js`, `src/options.js`: 확장 페이지의 스크립트. 마크업과 `manifest.json`, CSS는 `static/`에 있고 빌드 때 `dist/`로 복사된다.
- `src/lib/db.js`: 원본 기록 (IndexedDB, 추가만 함). `src/lib/events.js`: 기록 이벤트 형식 (`capture`, `quiz_result`). `src/lib/settings.js`: 설정 (`chrome.storage.local`). `src/lib/quiz-logic.js`: 출제/로컬 채점. `src/lib/llm.js`: 퀴즈 생성과 서술형 채점 (Anthropic SDK, 브라우저에서 직접 호출).
- 단위 테스트는 순수 모듈(`events.js`, `quiz-logic.js`)만 대상이다. 다른 모듈은 브라우저 API에 의존한다.

## 프로젝트 개요

외국어 학습 시 **심리적 저항**을 줄이는 것이 목표. 두 가지 핵심 기능:

- **표현 저장**: 브라우저 드래그, 읽는 아티클, 영상 자막, LLM과의 대화 등 다양한 source에서 표현을 받는다. 입력 source가 계속 늘어날 수 있으므로 입력 쪽은 유연하고 확장 가능해야 하며, 저장은 클릭 한 번 수준으로 쉬워야 한다.
- **퀴즈 생성**: 저장된 내용("**상태**"라 부름)을 기반으로 빈칸 채우기, 뜻 맞추기, 해석/번역 등 여러 유형의 퀴즈를 만든다. 퀴즈 풀이 결과도 상태에 반영될 수 있다.

## 설계 문서 규칙 (중요)

`design/`이 프로젝트의 단일 진실 공급원이다. `design → project` 관계는 `image → container` 관계와 같다.

- 메타 파일을 제외한 모든 프로젝트 파일은 `design/` 내용에 근거해야 한다. 변경이 생기면 먼저 `design/`에 반영하고, 프로젝트 파일을 그에 맞게 일관성 있게 수정한다.
- `design/high-level/`: 전체 아키텍처 명세 (구성요소의 기능, 연결관계, 의도). **이 디렉토리를 수정하려면 반드시 사용자의 허락을 받아야 한다.**
- `design/low-level/`: 구성요소별 구현 선택(사용 기술과 그 이유)을 기록한다. 구현 결정을 내리면 여기에 기록한다.
- 설계 문서는 `name`/`description` frontmatter를 가진 Markdown 파일이다.

## 핵심 설계 결정

전체 내용은 `design/high-level/system.md`의 "결정 사항" 섹션에 있다. 구현할 때 반드시 지켜야 할 것:

- **원본 기록 → 상태**: 사용자 입력은 변경하지 않는 기록(log)으로 보관하고, 상태는 그 기록에서 만들어낸다. 퀴즈 결과도 같은 기록에 남긴다. 상태 구현은 교체 가능해야 한다.
- **입력은 즉시 끝나고 실패하지 않는다.** LLM 가공 등 무거운 처리는 나중에 따로 하며, 사용자는 이를 의식하지 않아야 한다. 입력은 텍스트만 필수, 문맥(주변 문장, URL, 타임스탬프 등)은 선택 사항이다.
- **프라이버시**: 사용자가 버튼을 눌러 명시적으로 저장할 때만 저장한다. 암시적/자동 수집 금지. 문맥 수집은 사용자 동의가 있을 때만 한다.
- **"입력은 관대하게, 출력은 엄격하게"**: 엄격함은 철자 등 출력 정확성을 뜻한다. 퀴즈는 표현이 나온 문맥을 반영해야 한다.
- 기본 상태를 하나 두며, 입력할 때 상태 선택을 강요하지 않는다.
- **실행 환경**: 혼자 쓰는 로컬 앱. 원본 기록과 상태는 브라우저 안에 저장한다. 나중에 정적 파일로 배포될 수 있으므로 서버를 전제하지 않는다. LLM은 기업 API를 쓰며, API 키는 사용자가 직접 입력한다.
- **개발 순서**: 가장 얇은 전체 흐름(드래그 브라우저 확장 → 원본 기록 → 단순 퀴즈 페이지)을 먼저 만든다. 퀴즈 페이지는 접속하자마자 랜덤 유형의 퀴즈를 띄우고, 풀면 다음 문제로 넘어간다.
- `system.md` 하단의 `update_state` / `generate_quiz` / 벡터 DB field 방식은 확정이 아닌 스케치다. 벡터 DB는 데이터가 쌓인 뒤 원본 기록 위에서 실험할 대상이다.
- 나중으로 미룬 기능(자동 분류, export/import, Google Drive 연동 등)은 `todo.md`의 "나중에 추가할 기능"에 있다.

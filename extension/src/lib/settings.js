// 사용자 설정. chrome.storage.local 에 둔다 (원본 기록과는 별개).

export const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (기본)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (가장 저렴)" },
];

export const DEFAULT_SETTINGS = {
  apiKey: "",
  model: MODELS[0].id,
  nativeLanguage: "한국어",
  // 문맥 수집은 사용자가 동의해야만 켜진다.
  collectContext: false,
};

export async function getSettings() {
  return chrome.storage.local.get(DEFAULT_SETTINGS);
}

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch);
}

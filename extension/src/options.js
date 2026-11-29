import { countByType } from "./lib/db.js";
import { MODELS, getSettings, saveSettings } from "./lib/settings.js";

const $ = (id) => document.getElementById(id);

async function init() {
  const settings = await getSettings();

  const model = $("model");
  for (const m of MODELS) model.append(new Option(m.label, m.id));
  if (!MODELS.some((m) => m.id === settings.model)) model.append(new Option(settings.model, settings.model));

  $("apiKey").value = settings.apiKey;
  model.value = settings.model;
  $("nativeLanguage").value = settings.nativeLanguage;
  $("collectContext").checked = settings.collectContext;

  const save = async (patch) => {
    await saveSettings(patch);
    $("saved").textContent = "저장했습니다.";
    setTimeout(() => ($("saved").textContent = ""), 1500);
  };
  $("apiKey").addEventListener("change", (e) => save({ apiKey: e.target.value.trim() }));
  model.addEventListener("change", (e) => save({ model: e.target.value }));
  $("nativeLanguage").addEventListener("change", (e) => save({ nativeLanguage: e.target.value.trim() || "한국어" }));
  $("collectContext").addEventListener("change", (e) => save({ collectContext: e.target.checked }));
  $("settings").addEventListener("submit", (e) => e.preventDefault());

  $("captureCount").textContent = await countByType("capture");
  $("quizCount").textContent = await countByType("quiz_result");
}

init();

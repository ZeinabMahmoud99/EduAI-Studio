const $ = (selector) => document.querySelector(selector);

const state = {
  tab: "quiz",
  summary: null,
  quiz: null,
  activity: null,
  answers: {},
  currentProvider: "gemini",
};

const MAX_CHARS = 24000;
const TAB_LABELS = {
  summary: { action: "لخّص الدرس", badge: "تلخيص" },
  quiz: { action: "أنشئ الاختبار", badge: "اختبار" },
  activity: { action: "أنشئ النشاط", badge: "نشاط" },
};

const providerSelect = $("#provider");
const modelSelect = $("#model");
const apiKeyInput = $("#apiKey");

const MODELS = {
  gemini: [
    {
      value: "gemini-3.5-flash-lite",
      label: "Gemini 3.5 Flash-Lite (Free tier)",
    },
    {
      value: "gemini-3.8-flash",
      label: "Gemini 3.8 Flash (تحقق من إتاحة Free tier)",
    },
  ],
  openrouter: [
    { value: "openrouter/free", label: "OpenRouter Free Router (تلقائي)" },
    {
      value: "nvidia/nemotron-3-ultra-550b-a55b:free",
      label: "Nemotron 3 Ultra (Free)",
    },
    {
      value: "baidu/ernie-5.5-flash-preview:free",
      label: "ERNIE 5.5 Flash Preview (Free)",
    },
  ],
};

function updateModels() {
  const provider = providerSelect.value;
  modelSelect.innerHTML = MODELS[provider]
    .map((model) => `<option value="${model.value}">${model.label}</option>`)
    .join("");
  apiKeyInput.placeholder =
    provider === "gemini" ? "Gemini API Key" : "OpenRouter API Key";
  $("#keyStatus").textContent = sessionStorage.getItem(`${provider}_key`)
    ? "يوجد مفتاح محفوظ لهذه الجلسة."
    : "لم يتم إدخال مفتاح لهذا المزود.";
}
providerSelect.addEventListener("change", updateModels);

$("#saveKey").addEventListener("click", () => {
  const key = apiKeyInput.value.trim();
  if (!key) return showMessage("أدخل API Key أولاً.", "error");
  sessionStorage.setItem(`${providerSelect.value}_key`, key);
  $("#keyStatus").textContent = "تم حفظ المفتاح في الجلسة الحالية.";
  showMessage("تم حفظ المفتاح لهذه الجلسة فقط.", "success");
});

function syncTab() {
  document.querySelectorAll(".tab-button").forEach((button) => {
    const on = button.dataset.tab === state.tab;
    button.classList.toggle("active", on);
    button.setAttribute("aria-selected", on);
  });
  for (const name of Object.keys(TAB_LABELS)) {
    $(`#${name}Options`).classList.toggle("hidden", state.tab !== name);
  }
  $("#generateText").textContent = TAB_LABELS[state.tab].action;
  $("#contentBadge").textContent = TAB_LABELS[state.tab].badge;
}

document.querySelectorAll(".tab-button").forEach((button) => {
  button.addEventListener("click", () => {
    state.tab = button.dataset.tab;
    syncTab();
  });
});

$("#generateBtn").addEventListener("click", generateContent);

async function generateContent() {
  const topic = $("#topic").value.trim().slice(0, MAX_CHARS);
  const provider = providerSelect.value;
  const apiKey =
    sessionStorage.getItem(`${provider}_key`) || apiKeyInput.value.trim();

  if (!topic) return showMessage("ارفع ملف الدرس أو اكتب موضوعه أولاً.", "error");
  if (!apiKey)
    return showMessage("أدخل API Key واحفظه لهذه الجلسة أولاً.", "error");

  setLoading(true);
  hideMessage();
  try {
    const builders = {
      summary: buildSummaryPrompt,
      quiz: buildQuizPrompt,
      activity: buildActivityPrompt,
    };
    const prompt = builders[state.tab](topic);
    const raw = await callAI({
      provider,
      apiKey,
      model: modelSelect.value,
      prompt,
    });
    const data = parseJsonResponse(raw);

    if (state.tab === "summary") {
      validateSummary(data);
      state.summary = data;
      renderSummary(data);
    } else if (state.tab === "quiz") {
      validateQuiz(data);
      state.quiz = data;
      state.answers = {};
      renderQuiz(data);
    } else {
      validateActivity(data);
      state.activity = data;
      renderActivity(data);
    }
    $("#contentBadge").textContent = TAB_LABELS[state.tab].badge;
    showMessage(
      state.tab === "summary"
        ? "تم التلخيص. قارن الملخص بالدرس الأصلي قبل اعتماده."
        : "تم إنشاء المحتوى. راجع الأسئلة والإجابات قبل اعتماده.",
      "success",
    );
  } catch (error) {
    console.error(error);
    showMessage(error.message || "حدث خطأ غير متوقع أثناء الاتصال.", "error");
  } finally {
    setLoading(false);
  }
}

function buildSummaryPrompt(topic) {
  const withTerms = $("#includeTerms").checked;
  const sizes = {
    "قصير": "فقرة من جملتين إلى ثلاث، و4 إلى 5 نقاط أساسية",
    "متوسط": "فقرة من 3 إلى 4 جمل، و6 إلى 8 نقاط أساسية",
    "مفصل": "فقرة من 4 إلى 5 جمل، و10 إلى 14 نقطة تغطي كل أقسام الدرس",
  };
  return `لخّص الدرس التالي للطلاب باللغة العربية الفصحى المبسطة.
اعتمد على النص فقط ولا تضف معلومة غير موجودة فيه. إن كان النص بصيغة Markdown فتجاهل رموز التنسيق.
الحجم المطلوب: ${sizes[$("#summaryLength").value]}.
${withTerms ? "استخرج من 4 إلى 8 مصطلحات مهمة مع تعريف قصير لكل منها، كما وردت في النص." : 'اترك "terms" مصفوفة فارغة.'}
اكتب كل نقطة جملة كاملة مفهومة، وبدون ترقيم داخل النص.
أعد JSON صالحًا فقط دون Markdown أو أي نص إضافي، بهذا الشكل:
{"title":"عنوان الدرس","overview":"فقرة تلخص الفكرة العامة","key_points":["نقطة"],"terms":[{"term":"المصطلح","definition":"التعريف"}]}

نص الدرس:
${topic}`;
}

function validateSummary(data) {
  if (
    !data.title ||
    !data.overview ||
    !Array.isArray(data.key_points) ||
    !data.key_points.length
  )
    throw new Error("الملخص الذي رجع ناقص. جرّب مرة أخرى.");
  data.terms = Array.isArray(data.terms)
    ? data.terms.filter((t) => t && t.term && t.definition)
    : [];
}

function summaryToMarkdown(s) {
  const lines = [`# ${s.title}`, "", s.overview, "", "## النقاط الأساسية", ""];
  s.key_points.forEach((point) => lines.push(`- ${point}`));
  if (s.terms.length) {
    lines.push("", "## مصطلحات مهمة", "");
    s.terms.forEach((t) => lines.push(`- **${t.term}**: ${t.definition}`));
  }
  return lines.join("\n") + "\n";
}

function renderSummary(data) {
  const points = data.key_points
    .map((point) => `<li>${escapeHtml(point)}</li>`)
    .join("");
  const terms = data.terms.length
    ? `<h4 class="summary-heading">مصطلحات مهمة</h4>
       <dl class="term-grid">${data.terms
         .map(
           (t) =>
             `<div class="term"><dt>${escapeHtml(t.term)}</dt><dd>${escapeHtml(t.definition)}</dd></div>`,
         )
         .join("")}</dl>`
    : "";
  $("#output").innerHTML = `
    <h3 class="mb-4 text-2xl font-extrabold leading-10">${escapeHtml(data.title)}</h3>
    <p class="summary-overview">${escapeHtml(data.overview)}</p>
    <h4 class="summary-heading">النقاط الأساسية</h4>
    <ul class="point-list">${points}</ul>
    ${terms}
    <div class="output-actions">
      <button id="copySummary" class="btn-secondary">نسخ الملخص</button>
      <button id="downloadSummary" class="btn-secondary">تنزيل بصيغة .md</button>
      <button id="makeQuiz" class="btn-secondary">اصنع اختبارًا من هذا الدرس</button>
    </div>`;

  $("#copySummary").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(summaryToMarkdown(data));
      showMessage("تم نسخ الملخص.", "success");
    } catch {
      showMessage("المتصفح منع النسخ. استخدم زر التنزيل.", "error");
    }
  });
  $("#downloadSummary").addEventListener("click", () => {
    const blob = new Blob([summaryToMarkdown(data)], {
      type: "text/markdown;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "summary.md";
    link.click();
    URL.revokeObjectURL(link.href);
  });
  $("#makeQuiz").addEventListener("click", () => {
    state.tab = "quiz";
    syncTab();
    generateContent();
  });
}

function buildQuizPrompt(topic) {
  return `أنت مساعد متخصص في تصميم التقييمات التعليمية باللغة العربية.
أنشئ اختبارًا بناءً على الموضوع التالي فقط:
${topic}

المطلوب:
- عدد الأسئلة: ${$("#questionCount").value}
- مستوى الصعوبة: ${$("#difficulty").value}
- نوع الأسئلة: ${$("#questionType").value}
- اجعل الأسئلة واضحة ومناسبة للطلاب.
- لا تخترع حقائق خارج الموضوع.
- أعد JSON صالحًا فقط دون Markdown أو أي نص إضافي، بهذا الشكل:
{
  "title": "عنوان الاختبار",
  "description": "تعليمات قصيرة",
  "questions": [
    {
      "type": "mcq",
      "question": "نص السؤال",
      "options": ["اختيار أ", "اختيار ب", "اختيار ج", "اختيار د"],
      "answer": 0,
      "explanation": "تفسير مختصر للإجابة"
    },
    {
      "type": "boolean",
      "question": "نص العبارة",
      "options": ["صح", "خطأ"],
      "answer": 0,
      "explanation": "تفسير مختصر"
    }
  ]
}
في answer ضع رقم الاختيار بدءًا من صفر. في أسئلة الصح والخطأ: 0 تعني صح و1 تعني خطأ.`;
}

function buildActivityPrompt(topic) {
  const type = $("#activityType").value;
  const instructions = {
    matching: `أنشئ نشاط توصيل مصطلحات بتعريفاتها. أعد JSON بالشكل:
{"title":"عنوان النشاط","instructions":"التعليمات","pairs":[{"term":"المصطلح","definition":"التعريف"}]}
أنشئ 5 أزواج على الأقل، واجعل التعريفات بترتيب مختلف عن المصطلحات عند العرض أو اترك ترتيبها للتطبيق.`,
    ordering: `أنشئ نشاط ترتيب خطوات. أعد JSON بالشكل:
{"title":"عنوان النشاط","instructions":"التعليمات","steps":["الخطوة الأولى","الخطوة الثانية","الخطوة الثالثة","الخطوة الرابعة"]}
أنشئ من 4 إلى 6 خطوات بالترتيب الصحيح.`,
    flashcards: `أنشئ بطاقات تعليمية. أعد JSON بالشكل:
{"title":"عنوان النشاط","instructions":"راجع البطاقات وتذكر الإجابة","cards":[{"front":"سؤال أو مصطلح","back":"الإجابة أو التعريف"}]}
أنشئ 6 بطاقات على الأقل.`,
  };
  return `أنت مصمم أنشطة تعليمية. استخدم الموضوع التالي فقط:
${topic}
نوع النشاط: ${type}
${instructions[type]}
أعد JSON صالحًا فقط دون Markdown أو نص إضافي. استخدم اللغة العربية.`;
}

async function callAI({ provider, apiKey, model, prompt }) {
  if (provider === "openrouter") {
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": window.location.origin,
          "X-Title": "EduAI Studio",
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "Return valid JSON only. Do not wrap it in Markdown fences.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.4,
        }),
      },
    );
    const result = await response.json();
    if (!response.ok)
      throw new Error(
        result.error?.message || `OpenRouter error: ${response.status}`,
      );
    return result.choices?.[0]?.message?.content || "";
  }

  // Gemini REST API: model IDs are configurable because Google's free-tier model access can change.
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: "application/json",
        },
      }),
    },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      result.error?.message || `Gemini error: ${response.status}`,
    );
  return (
    result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("") || ""
  );
}

function parseJsonResponse(raw) {
  if (!raw) throw new Error("لم يرجع الموديل أي محتوى.");
  const cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1)
    throw new Error(
      "الاستجابة ليست JSON صالحًا. جرّب مرة أخرى أو غيّر الموديل.",
    );
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error("تعذر قراءة JSON من الاستجابة. جرّب مرة أخرى.");
  }
}

function validateQuiz(data) {
  if (!data.title || !Array.isArray(data.questions) || !data.questions.length)
    throw new Error("بيانات الاختبار غير مكتملة.");
  data.questions.forEach((q) => {
    if (
      !q.question ||
      !Array.isArray(q.options) ||
      !Number.isInteger(q.answer) ||
      q.answer < 0 ||
      q.answer >= q.options.length
    ) {
      throw new Error("أحد الأسئلة يحتوي على بيانات أو إجابة غير صالحة.");
    }
  });
}

function validateActivity(data) {
  const type = $("#activityType").value;
  if (!data.title) throw new Error("بيانات النشاط غير مكتملة.");
  if (
    type === "matching" &&
    (!Array.isArray(data.pairs) || data.pairs.length < 2)
  )
    throw new Error("لم يتم إنشاء أزواج كافية للنشاط.");
  if (
    type === "ordering" &&
    (!Array.isArray(data.steps) || data.steps.length < 2)
  )
    throw new Error("لم يتم إنشاء خطوات كافية.");
  if (
    type === "flashcards" &&
    (!Array.isArray(data.cards) || !data.cards.length)
  )
    throw new Error("لم يتم إنشاء بطاقات.");
}

function renderQuiz(quiz) {
  const output = $("#output");
  output.innerHTML = `
    <div class="mb-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-xl font-extrabold">${escapeHtml(quiz.title)}</h3>
        <span class="pill">${quiz.questions.length} أسئلة</span>
      </div>
      <p class="mt-2 text-sm leading-7 text-slate-500">${escapeHtml(quiz.description || "اختر الإجابة الصحيحة لكل سؤال.")}</p>
    </div>
    <form id="quizForm">
      ${quiz.questions
        .map(
          (q, index) => `
        <article class="question-card" data-question="${index}">
          <div class="mb-3 flex items-start gap-2">
            <span class="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-extrabold text-teal-700">${index + 1}</span>
            <h4 class="font-bold leading-7">${escapeHtml(q.question)}</h4>
          </div>
          ${q.options
            .map(
              (option, optionIndex) => `
            <label class="option-label">
              <input type="radio" name="q${index}" value="${optionIndex}" />
              <span>${escapeHtml(option)}</span>
            </label>`,
            )
            .join("")}
          <div class="explanation hidden mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-6 text-slate-600"></div>
        </article>`,
        )
        .join("")}
      <button type="submit" class="btn-primary mt-5 w-full">تصحيح الاختبار وعرض النتيجة</button>
    </form>
    <div id="quizResult" class="mt-4"></div>`;
  $("#quizForm").addEventListener("submit", gradeQuiz);
}

function gradeQuiz(event) {
  event.preventDefault();
  const quiz = state.quiz;
  let score = 0;
  quiz.questions.forEach((q, index) => {
    const selected = document.querySelector(`input[name="q${index}"]:checked`);
    const card = document.querySelector(`[data-question="${index}"]`);
    const explanation = card.querySelector(".explanation");
    const isCorrect = selected && Number(selected.value) === q.answer;
    if (isCorrect) score++;
    card.querySelectorAll(".option-label").forEach((label, optionIndex) => {
      if (optionIndex === q.answer) label.classList.add("answer-good");
      else if (selected && optionIndex === Number(selected.value))
        label.classList.add("answer-bad");
    });
    explanation.classList.remove("hidden");
    explanation.innerHTML = `<strong>${isCorrect ? "إجابة صحيحة ✓" : "الإجابة الصحيحة: " + escapeHtml(q.options[q.answer])}</strong><br>${escapeHtml(q.explanation || "")}`;
  });
  const percent = Math.round((score / quiz.questions.length) * 100);
  $("#quizResult").innerHTML = `
    <div class="result-box text-center">
      <div class="text-sm font-bold text-slate-500">نتيجتك</div>
      <div class="my-1 text-4xl font-extrabold text-teal-700">${score} / ${quiz.questions.length}</div>
      <div class="font-bold">${percent}%</div>
      <p class="mt-2 text-sm">${percent >= 80 ? "ممتاز! أداء رائع 👏" : percent >= 50 ? "أداء جيد، راجع الإجابات وحاول مرة أخرى." : "لا بأس، راجع الدرس ثم أعد المحاولة."}</p>
      <button class="btn-secondary mt-3" onclick="window.retryQuiz()">إعادة الاختبار</button>
    </div>`;
  $("#quizForm button[type='submit']").disabled = true;
  $("#quizForm button[type='submit']").classList.add("opacity-50");
}
window.retryQuiz = () => renderQuiz(state.quiz);

function renderActivity(data) {
  const type = $("#activityType").value;
  const output = $("#output");
  let body = "";
  if (type === "matching") {
    const shuffled = [...data.pairs].sort(() => Math.random() - 0.5);
    body = `<div class="grid gap-3 md:grid-cols-2">
      ${data.pairs
        .map(
          (pair, i) => `
        <div class="activity-item">
          <strong>${escapeHtml(pair.term)}</strong>
          <select data-match="${i}">
            <option value="">اختر التعريف المناسب</option>
            ${shuffled.map((item) => `<option value="${data.pairs.indexOf(item)}">${escapeHtml(item.definition)}</option>`).join("")}
          </select>
        </div>`,
        )
        .join("")}
    </div>
    <button id="checkActivity" class="btn-primary mt-4 w-full">تحقق من الإجابات</button>
    <div id="activityResult" class="mt-3"></div>`;
  } else if (type === "ordering") {
    const shuffled = [...data.steps].sort(() => Math.random() - 0.5);
    body = `<div class="space-y-2">${shuffled
      .map(
        (step, i) => `
      <label class="activity-item flex items-center gap-3">
        <span class="pill">${i + 1}</span><span class="flex-1">${escapeHtml(step)}</span>
        <select data-step="${data.steps.indexOf(step)}" class="!mt-0 !w-20">
          ${data.steps.map((_, n) => `<option value="${n}">${n + 1}</option>`).join("")}
        </select>
      </label>`,
      )
      .join("")}</div>
      <button id="checkActivity" class="btn-primary mt-4 w-full">تحقق من الترتيب</button>
      <div id="activityResult" class="mt-3"></div>`;
  } else {
    body = `<div class="grid gap-3 sm:grid-cols-2">${data.cards
      .map(
        (card, i) => `
      <button class="flashcard activity-item min-h-32 text-right" data-card="${i}">
        <span class="pill">بطاقة ${i + 1}</span>
        <strong class="mt-3 block text-base">${escapeHtml(card.front)}</strong>
        <span class="card-back mt-3 hidden border-t border-slate-200 pt-3 leading-7 text-teal-700">${escapeHtml(card.back)}</span>
        <span class="card-hint mt-2 block text-xs text-slate-400">اضغط لإظهار الإجابة</span>
      </button>`,
      )
      .join("")}</div>`;
  }

  output.innerHTML = `
    <div class="mb-4">
      <h3 class="text-xl font-extrabold">${escapeHtml(data.title)}</h3>
      <p class="mt-2 text-sm leading-7 text-slate-500">${escapeHtml(data.instructions || "")}</p>
    </div>${body}`;

  if (type === "matching") {
    $("#checkActivity").addEventListener("click", () => {
      let score = 0;
      data.pairs.forEach((_, i) => {
        if (Number(document.querySelector(`[data-match="${i}"]`).value) === i)
          score++;
      });
      $("#activityResult").innerHTML =
        `<div class="result-box text-center font-bold">نتيجتك: ${score} من ${data.pairs.length}</div>`;
    });
  } else if (type === "ordering") {
    $("#checkActivity").addEventListener("click", () => {
      let score = 0;
      data.steps.forEach((_, originalIndex) => {
        const selected = document.querySelector(
          `[data-step="${originalIndex}"]`,
        );
        if (Number(selected.value) === originalIndex) score++;
      });
      $("#activityResult").innerHTML =
        `<div class="result-box text-center font-bold">عدد الخطوات في موضعها الصحيح: ${score} من ${data.steps.length}</div>`;
    });
  } else {
    document.querySelectorAll(".flashcard").forEach((card) => {
      card.addEventListener("click", () => {
        card.querySelector(".card-back").classList.toggle("hidden");
        card.querySelector(".card-hint").textContent = card
          .querySelector(".card-back")
          .classList.contains("hidden")
          ? "اضغط لإظهار الإجابة"
          : "اضغط لإخفاء الإجابة";
      });
    });
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char],
  );
}

function setLoading(loading) {
  $("#generateBtn").disabled = loading;
  $("#generateBtn").setAttribute("aria-busy", loading);
  $("#loadingSpinner").classList.toggle("hidden", !loading);
  $("#generateText").textContent = loading
    ? "جاري المعالجة..."
    : TAB_LABELS[state.tab].action;
}

function showMessage(message, type) {
  const feedback = $("#feedback");
  feedback.className = `rounded-xl border px-4 py-3 text-sm ${type === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`;
  feedback.textContent = message;
}
function hideMessage() {
  $("#feedback").classList.add("hidden");
}

updateModels();
syncTab();

// رفع ملف الدرس
const topicInput = $("#topic");
const dropzone = $("#dropzone");

function updateCount() {
  const n = topicInput.value.trim().length;
  const over = n > MAX_CHARS;
  $("#charCount").textContent = over
    ? `${n} حرف (سيُستخدم أول ${MAX_CHARS})`
    : `${n} حرف`;
  $("#charCount").classList.toggle("text-rose-600", over);
}
topicInput.addEventListener("input", updateCount);

async function loadLessonFile(file) {
  if (!file) return;
  if (!/\.(txt|md|markdown)$/i.test(file.name))
    return showMessage("الملفات المدعومة هي .txt و .md فقط.", "error");
  if (file.size > 1024 * 1024)
    return showMessage("الملف أكبر من 1 ميجابايت.", "error");

  const text = (await file.text()).replace(/^\uFEFF/, "").trim();
  if (!text) return showMessage("الملف فارغ.", "error");
  if (text.includes("\uFFFD"))
    return showMessage(
      "الترميز غير مقروء. احفظ الملف بترميز UTF-8 وارفعه مرة أخرى.",
      "error",
    );

  topicInput.value = text;
  $("#fileName").textContent = file.name;
  $("#fileChip").classList.remove("hidden");
  updateCount();
  hideMessage();
}

$("#lessonFile").addEventListener("change", (event) => {
  loadLessonFile(event.target.files[0]);
  event.target.value = "";
});
$("#clearFile").addEventListener("click", () => {
  topicInput.value = "";
  $("#fileChip").classList.add("hidden");
  updateCount();
});
["dragenter", "dragover"].forEach((name) =>
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  }),
);
["dragleave", "drop"].forEach((name) =>
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  }),
);
dropzone.addEventListener("drop", (event) =>
  loadLessonFile(event.dataTransfer.files[0]),
);

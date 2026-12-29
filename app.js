// =========================================================================
// Google Apps Script Web App URL यहाँ पेस्ट करें (README_SETUP_HINDI.md देखें)
// =========================================================================
const APP_CONFIG = {
  SHEET_WEBHOOK_URL: "https://script.google.com/macros/s/AKfycbywSISRZyeU9v8aJHWAame4eOQOqD3Y3I3t263QBgzlS43H1G0VF9iDXTUWK7AWDpd4/exec",
  QUESTIONS_PER_TEST: 20,
  RECENT_HISTORY_KEY: "bhinai_census_recent_qids_v1"
};

const LETTERS = ["A", "B", "C", "D"];

// प्रशिक्षण समय-सारिणी (Day 1, Day 2, Day 3 व Overall) के अनुसार विषय मैपिंग
const TEST_MODES = {
  day1: {
    label: "Day 1 (प्रथम दिवस)",
    topics: [
      "1. परिचय एवं जनगणना अधिनियम 1948",
      "2. भवन, मकान, परिवार एवं ले-आउट मैप",
      "3. AHL, स्व-गणना (SE) एवं PE मोबाइल ऐप",
      "4. प्रश्न 1–13 (जनसांख्यिकी, धर्म, जाति, दिव्यांगता)"
    ]
  },
  day2: {
    label: "Day 2 (द्वितीय दिवस)",
    topics: [
      "5. प्रश्न 14–17 (भाषा, साक्षरता एवं शिक्षा)",
      "6. प्रश्न 18–25 (आर्थिक गतिविधि एवं श्रमिक)",
      "7. प्रश्न 26–40 (प्रवास, प्रजनन एवं दस्तावेज़)"
    ]
  },
  day3: {
    label: "Day 3 (तृतीय दिवस)",
    topics: [
      "2. भवन, मकान, परिवार एवं ले-आउट मैप",
      "3. AHL, स्व-गणना (SE) एवं PE मोबाइल ऐप",
      "8. बेघर गणना, पुनरीक्षण दौर एवं सुपरवाइजर"
    ]
  },
  overall: {
    label: "Overall (संपूर्ण टेस्ट)",
    topics: null // सभी 8 विषय
  }
};

let state = {
  attemptId: "",
  testMode: "day1",
  user: { hlb: "", name: "", mobile: "" },
  questions: [],
  answers: {}, // index -> chosenOptionIndex (0..3)
  currentIdx: 0,
  startTimeMs: 0,
  timerHandle: null,
  submitted: false
};

const el = (id) => document.getElementById(id);

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getRecentIds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(APP_CONFIG.RECENT_HISTORY_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function saveRecentIds(ids) {
  try {
    const prev = JSON.parse(localStorage.getItem(APP_CONFIG.RECENT_HISTORY_KEY) || "[]");
    const merged = [...prev, ...ids].slice(-200); // avoid last 200 seen questions
    localStorage.setItem(APP_CONFIG.RECENT_HISTORY_KEY, JSON.stringify(merged));
  } catch {}
}

// Stratified random selection across selected mode's topics (Day 1 / Day 2 / Day 3 / Overall)
function pickStratified20Questions() {
  const all = window.CENSUS_QUESTIONS || [];
  const modeCfg = TEST_MODES[state.testMode] || TEST_MODES.overall;
  const allowedSet = modeCfg.topics ? new Set(modeCfg.topics) : null;
  const modePool = allowedSet ? all.filter((q) => allowedSet.has(q.topic)) : all;

  const recent = getRecentIds();
  const byTopic = {};
  for (const q of modePool) {
    if (!byTopic[q.topic]) byTopic[q.topic] = [];
    byTopic[q.topic].push(q);
  }
  const topics = Object.keys(byTopic);
  const picked = [];
  const pickedIds = new Set();

  // Pick evenly across topics in the selected Day / Overall mode
  const perTopic = Math.max(2, Math.floor(APP_CONFIG.QUESTIONS_PER_TEST / Math.max(1, topics.length)));
  for (const t of shuffle(topics)) {
    const poolUnseen = shuffle(byTopic[t].filter((q) => !recent.has(q.id)));
    const poolAll = shuffle(byTopic[t]);
    const source = poolUnseen.length >= perTopic ? poolUnseen : poolAll;
    for (const q of source.slice(0, perTopic)) {
      if (picked.length < APP_CONFIG.QUESTIONS_PER_TEST && !pickedIds.has(q.id)) {
        picked.push(q);
        pickedIds.add(q.id);
      }
    }
  }

  // Fill remaining slots round-robin across distinct chapters so every chapter is evenly balanced
  const shufTopics = shuffle(topics);
  let tIdx = 0;
  let guard = 0;
  while (picked.length < APP_CONFIG.QUESTIONS_PER_TEST && guard < 200) {
    guard++;
    const t = shufTopics[tIdx % shufTopics.length];
    tIdx++;
    const unseen = shuffle(byTopic[t].filter((q) => !pickedIds.has(q.id) && !recent.has(q.id)));
    const fallback = shuffle(byTopic[t].filter((q) => !pickedIds.has(q.id)));
    const cand = unseen[0] || fallback[0];
    if (cand) {
      picked.push(cand);
      pickedIds.add(cand.id);
    }
  }

  saveRecentIds([...pickedIds]);

  // Shuffle option order for each question so answers aren't predictable
  return shuffle(picked).map((q) => {
    const indexed = q.o.map((text, idx) => ({ text, isCorrect: idx === q.a }));
    const shufOpts = shuffle(indexed);
    return {
      id: q.id,
      topic: q.topic,
      q: q.q,
      o: shufOpts.map((x) => x.text),
      a: shufOpts.findIndex((x) => x.isCorrect)
    };
  });
}

function computeStats() {
  let answered = 0;
  let score = 0;
  state.questions.forEach((q, idx) => {
    if (state.answers[idx] !== undefined) {
      answered++;
      if (state.answers[idx] === q.a) score++;
    }
  });
  return { answered, score, total: state.questions.length };
}

function sendToGoogleSheet(statusLabel, useBeacon = false) {
  const url = (APP_CONFIG.SHEET_WEBHOOK_URL || "").trim();
  const { answered, score, total } = computeStats();
  const elapsedSec = Math.max(1, Math.round((Date.now() - state.startTimeMs) / 1000));
  const modeLabel = (TEST_MODES[state.testMode] || TEST_MODES.overall).label;
  const payload = {
    attemptId: state.attemptId,
    status: `${statusLabel} [${modeLabel}]`,
    testMode: modeLabel,
    hlb: state.user.hlb,
    name: state.user.name,
    mobile: state.user.mobile,
    answered: answered,
    total: total,
    score: score,
    percent: Math.round((score / total) * 100),
    durationSec: elapsedSec,
    timestamp: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
  };

  // Always keep local backup
  try {
    localStorage.setItem("bhinai_last_attempt", JSON.stringify(payload));
  } catch {}

  if (!url) {
    el("syncStatus").textContent = "स्थानीय ऑटो-सेव (शीट URL सेट नहीं)";
    return;
  }

  const body = JSON.stringify(payload);
  if (useBeacon && navigator.sendBeacon) {
    const blob = new Blob([body], { type: "text/plain;charset=utf-8" });
    navigator.sendBeacon(url, blob);
    return;
  }

  fetch(url, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body,
    keepalive: true
  })
    .then(() => {
      el("syncStatus").textContent = `शीट में सेव (${answered}/${total})`;
    })
    .catch(() => {
      el("syncStatus").textContent = "ऑफ़लाइन बैकअप सेव";
    });
}

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function renderQuestion() {
  const q = state.questions[state.currentIdx];
  const total = state.questions.length;
  el("qCounter").textContent = `प्रश्न ${state.currentIdx + 1} / ${total}`;
  el("topicBadge").textContent = q.topic;
  el("qText").textContent = `प्र.${state.currentIdx + 1}. ${q.q}`;
  el("progressFill").style.width = `${((state.currentIdx + 1) / total) * 100}%`;

  const wrap = el("optionsWrap");
  wrap.innerHTML = "";
  q.o.forEach((optText, idx) => {
    const div = document.createElement("div");
    div.className = "opt" + (state.answers[state.currentIdx] === idx ? " selected" : "");
    div.innerHTML = `<span class="opt-letter">${LETTERS[idx]}</span><span>${optText}</span>`;
    div.onclick = () => {
      state.answers[state.currentIdx] = idx;
      renderQuestion();
      sendToGoogleSheet("अधूरा (In Progress)");
    };
    wrap.appendChild(div);
  });

  el("prevBtn").disabled = state.currentIdx === 0;
  el("nextBtn").disabled = state.currentIdx === total - 1;

  const dots = el("qDots");
  dots.innerHTML = "";
  state.questions.forEach((_, idx) => {
    const b = document.createElement("button");
    b.className = "dot" + (state.answers[idx] !== undefined ? " answered" : "") + (idx === state.currentIdx ? " current" : "");
    b.textContent = idx + 1;
    b.onclick = () => {
      state.currentIdx = idx;
      renderQuestion();
    };
    dots.appendChild(b);
  });
}

function startQuiz() {
  state.attemptId = `BHINAI_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  state.questions = pickStratified20Questions();
  state.answers = {};
  state.currentIdx = 0;
  state.startTimeMs = Date.now();
  state.submitted = false;

  const modeLabel = (TEST_MODES[state.testMode] || TEST_MODES.overall).label;
  el("userBanner").textContent = `${state.user.name} (HLB: ${state.user.hlb}) | ${modeLabel}`;
  el("startScreen").classList.add("hidden");
  el("resultScreen").classList.add("hidden");
  el("quizScreen").classList.remove("hidden");

  if (state.timerHandle) clearInterval(state.timerHandle);
  state.timerHandle = setInterval(() => {
    const sec = Math.floor((Date.now() - state.startTimeMs) / 1000);
    el("timerText").textContent = formatTime(sec);
  }, 1000);

  renderQuestion();
  sendToGoogleSheet("प्रारंभ (Started)");
}

function submitQuiz() {
  if (state.submitted) return;
  state.submitted = true;
  if (state.timerHandle) clearInterval(state.timerHandle);

  sendToGoogleSheet("पूर्ण (Submitted)");

  const { answered, score, total } = computeStats();
  const elapsedSec = Math.max(1, Math.round((Date.now() - state.startTimeMs) / 1000));
  const pct = Math.round((score / total) * 100);

  el("quizScreen").classList.add("hidden");
  el("resultScreen").classList.remove("hidden");
  el("finalScore").textContent = `${score} / ${total} (${pct}%)`;
  const modeLabel = (TEST_MODES[state.testMode] || TEST_MODES.overall).label;
  el("finalMeta").textContent = `${modeLabel} | नाम: ${state.user.name} | HLB: ${state.user.hlb} | हल किए: ${answered}/${total} | समय: ${formatTime(elapsedSec)}`;

  const rev = el("reviewWrap");
  rev.innerHTML = "";
  state.questions.forEach((q, idx) => {
    const userAns = state.answers[idx];
    const isOk = userAns === q.a;
    const item = document.createElement("div");
    item.className = "review-item " + (isOk ? "review-ok" : "review-bad");
    const yourText = userAns !== undefined ? `(${LETTERS[userAns]}) ${q.o[userAns]}` : "छोड़ा गया";
    const rightText = `(${LETTERS[q.a]}) ${q.o[q.a]}`;
    item.innerHTML = `
      <div><strong>प्र.${idx + 1}.</strong> ${q.q}</div>
      <div style="margin-top:4px;"><strong>आपका उत्तर:</strong> ${yourText}</div>
      <div><strong>सही उत्तर:</strong> ${rightText}</div>
    `;
    rev.appendChild(item);
  });
}

el("startBtn").onclick = () => {
  const hlb = el("hlbInput").value.trim();
  const name = el("nameInput").value.trim();
  const mobile = el("mobileInput").value.trim();
  const err = el("formErr");

  if (!hlb || !name || !/^[6-9]\d{9}$/.test(mobile)) {
    err.textContent = "कृपया सही HLB नं., पूरा नाम और 10 अंकों का वैध मोबाइल नंबर दर्ज करें।";
    err.classList.remove("hidden");
    return;
  }
  err.classList.add("hidden");
  state.user = { hlb, name, mobile };
  startQuiz();
};

el("prevBtn").onclick = () => {
  if (state.currentIdx > 0) {
    state.currentIdx--;
    renderQuestion();
  }
};
el("nextBtn").onclick = () => {
  if (state.currentIdx < state.questions.length - 1) {
    state.currentIdx++;
    renderQuestion();
  }
};
el("submitBtn").onclick = () => {
  const { answered, total } = computeStats();
  if (answered < total && !confirm(`आपने ${answered}/${total} प्रश्न ही हल किए हैं। क्या आप टेस्ट सबमिट करना चाहते हैं?`)) {
    return;
  }
  submitQuiz();
};
document.querySelectorAll("#modeGrid .mode-card").forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll("#modeGrid .mode-card").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.testMode = btn.getAttribute("data-mode") || "day1";
  };
});

el("newTestBtn").onclick = () => startQuiz();
el("changeModeBtn").onclick = () => {
  el("resultScreen").classList.add("hidden");
  el("startScreen").classList.remove("hidden");
};

// Save partial/incomplete progress automatically if tab is closed or hidden
window.addEventListener("beforeunload", () => {
  if (state.attemptId && !state.submitted) {
    sendToGoogleSheet("अधूरा छोड़ा (Abandoned)", true);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && state.attemptId && !state.submitted) {
    sendToGoogleSheet("अधूरा (In Progress)", true);
  }
});

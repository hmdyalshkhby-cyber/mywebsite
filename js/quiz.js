/* ==========================================================================
   quiz.js — reusable quiz engine used by lecture quizzes, comprehensive
   section quizzes, and language quizzes.

   Question format (old questions keep working unchanged):
     single answer   : { "question": "...", "options": [...], "correct": 0 }
     multiple answers: { "question": "...", "options": [...], "correct": [0, 1, 2] }
   Any number of options and any number of correct answers are supported.
   ========================================================================== */

const QUIZ_LETTERS = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "ط", "ي", "ك", "ل", "م", "ن", "س", "ع", "ف", "ص", "ق", "ر"];
const QUIZ_INSTANT_KEY = "masar_quiz_instant";
const QUIZ_STATUS = {
  correct: { label: "Correct", badge: "badge-success", icon: "fa-circle-check" },
  wrong: { label: "Wrong", badge: "qx-badge-danger", icon: "fa-circle-xmark" },
  skipped: { label: "Skipped", badge: "badge-accent", icon: "fa-forward" },
  unanswered: { label: "Unanswered", badge: "qx-badge-muted", icon: "fa-circle-minus" }
};

class QuizEngine {
  /**
   * @param {Object} opts
   * @param {Array}  opts.questions  [{question, options[], correct: number|number[]}]
   * @param {HTMLElement} opts.mount root element to render into
   * @param {string} opts.title      shown above the quiz
   * @param {string} opts.storageKey localStorage key to persist best result
   * @param {Object} [opts.meta]     quiz type / section / lecture, saved with the history record
   */
  constructor(opts) {
    this.questions = shuffleOptionsPreserved(opts.questions);
    this.mount = opts.mount;
    this.title = opts.title || "اختبار";
    this.storageKey = opts.storageKey || null;
    this.meta = opts.meta || {};
    this.instant = Store.get(QUIZ_INSTANT_KEY, true);
    this.signature = JSON.stringify(this.questions.map((q) => [q.question, q.options, q.correct]));
    this.restore();
    // محاولة انتهت لكن تعذر حفظها سابقًا (امتلاء التخزين): نعيد المحاولة
    if (this.finished && this.unsavedAt) this.saveToHistory(this.unsavedAt);
    this.render();
  }

  /* ---------- state ---------- */
  reset() {
    const n = this.questions.length;
    this.current = 0;
    this.answers = Array.from({ length: n }, () => []);
    this.checked = new Array(n).fill(false);
    this.skipped = new Array(n).fill(false);
    this.finished = false;
    this.attemptId = QuizHistory.newId(); // هوية المحاولة: تمنع تكرار حفظها
    this.unsavedAt = null;
  }

  restore() {
    this.reset();
    const saved = this.storageKey ? Store.get(`${this.storageKey}_attempt`) : null;
    if (!saved || saved.signature !== this.signature) return;
    ["current", "answers", "checked", "skipped", "finished", "attemptId", "unsavedAt"].forEach((k) => {
      if (saved[k] !== undefined) this[k] = saved[k];
    });
  }

  persist() {
    if (!this.storageKey) return;
    const { signature, current, answers, checked, skipped, finished, attemptId, unsavedAt } = this;
    Store.set(`${this.storageKey}_attempt`, { signature, current, answers, checked, skipped, finished, attemptId, unsavedAt });
  }

  correctList(i) {
    const c = this.questions[i].correct;
    return Array.isArray(c) ? c : [c];
  }

  isMultiple(i) {
    return this.questions[i].type === "multiple" || this.correctList(i).length > 1;
  }

  /** Right only when every correct option is chosen and nothing else. */
  isRight(i) {
    const a = this.answers[i], c = this.correctList(i);
    return a.length === c.length && c.every((x) => a.includes(x));
  }

  /** Result status, used in the final score and in review mode. */
  status(i) {
    if (this.answers[i].length) return this.isRight(i) ? "correct" : "wrong";
    return this.skipped[i] ? "skipped" : "unanswered";
  }

  counts() {
    const c = { total: this.questions.length, correct: 0, wrong: 0, skipped: 0, unanswered: 0 };
    this.questions.forEach((_, i) => { c[this.status(i)]++; });
    c.answered = c.correct + c.wrong;
    return c;
  }

  /* ---------- solving ---------- */
  render() {
    if (!this.questions.length) {
      this.mount.innerHTML = `<div class="empty-state"><i class="fa-solid fa-clipboard-question"></i><h4>لا توجد أسئلة في هذا الاختبار</h4></div>`;
      return;
    }
    if (this.finished) return this.renderResult();
    this.mount.innerHTML = `
      <div class="quiz-shell qx-shell page-enter">
        <div class="quiz-progress-wrap">
          <div class="quiz-progress-track"><div class="quiz-progress-fill" id="qProgressFill"></div></div>
          <div class="quiz-progress-label" id="qProgressLabel"></div>
        </div>
        <div class="qx-layout">
          <div>
            <div class="quiz-card" id="qCard"></div>
            <div class="quiz-nav qx-nav" id="qNav"></div>
          </div>
          <aside class="quiz-card qx-side" id="qSide" aria-label="حالة الأسئلة"></aside>
        </div>
      </div>
    `;
    this.renderQuestion();
  }

  updateProgress() {
    const c = this.counts();
    $("#qProgressFill", this.mount).style.width = `${Math.round((c.answered / c.total) * 100)}%`;
    $("#qProgressLabel", this.mount).innerHTML = `<strong>السؤال ${this.current + 1} من ${c.total}</strong><span class="qx-count">تمت الإجابة: <b>${c.answered}</b></span><span class="qx-count">المتبقي: <b>${c.total - c.answered}</b></span>`;
  }

  optionMarkup(i, locked, review) {
    const q = this.questions[i], chosen = this.answers[i], right = this.correctList(i);
    const type = this.isMultiple(i) ? "checkbox" : "radio";
    return q.options.map((opt, j) => {
      const picked = chosen.includes(j);
      const cls = [
        picked ? "selected" : "",
        locked ? "is-locked" : "",
        locked && right.includes(j) ? "correct" : "",
        locked && picked && !right.includes(j) ? "incorrect" : ""
      ].join(" ");
      return `
        <label class="quiz-option ${cls}">
          <input type="${type}" class="qx-input" name="q${review ? "r" : ""}${i}" value="${j}" ${picked ? "checked" : ""} ${locked ? "disabled" : ""}>
          <span class="opt-letter">${QUIZ_LETTERS[j] || j + 1}</span>
          <span class="opt-text" dir="auto">${escapeHtml(opt)}</span>
          ${review && picked ? `<span class="qx-tag">إجابتك</span>` : ""}
          ${review && right.includes(j) ? `<span class="qx-tag">الإجابة الصحيحة</span>` : ""}
          <i class="fa-solid fa-circle-check opt-icon icon-correct" aria-hidden="true"></i>
          <i class="fa-solid fa-circle-xmark opt-icon icon-incorrect" aria-hidden="true"></i>
        </label>`;
    }).join("");
  }

  answerText(i, list) {
    if (!list.length) return "لم تتم الإجابة";
    return [...list].sort((a, b) => a - b)
      .map((j) => `${QUIZ_LETTERS[j] || j + 1}. ${this.questions[i].options[j]}`).join(" ، ");
  }

  renderQuestion() {
    this.updateProgress();
    const i = this.current;
    const q = this.questions[i];
    const locked = this.checked[i];
    const needsCheck = this.instant && !locked && (this.isMultiple(i) || this.answers[i].length > 0);

    const card = $("#qCard", this.mount);
    card.classList.toggle("qx-enter", card.dataset.q !== String(i)); // animate only on question change
    card.dataset.q = i;
    card.innerHTML = `
      <div class="quiz-question-num"><i class="fa-solid fa-circle-question"></i> ${escapeHtml(this.title)}</div>
      <h3 class="quiz-question" dir="auto">${escapeHtml(q.question)}</h3>
      <p class="qx-hint">${this.isMultiple(i) ? "اختر جميع الإجابات الصحيحة" : "اختر إجابة واحدة"}</p>
      <div class="quiz-options" role="group">${this.optionMarkup(i, locked)}</div>
      ${needsCheck ? `<button type="button" class="btn btn-accent btn-sm qx-check" id="qCheck" ${this.answers[i].length ? "" : "disabled"}>Submit Answer</button>` : ""}
      <div aria-live="polite">${locked ? `
        <div class="qx-feedback ${this.isRight(i) ? "ok" : "bad"}">
          <strong><bdi dir="ltr">${this.isRight(i) ? "Correct Answer!" : "Wrong Answer!"}</bdi></strong>
          ${this.isRight(i) ? "" : `<div>الإجابة الصحيحة: <bdi>${escapeHtml(this.answerText(i, this.correctList(i)))}</bdi></div>`}
        </div>` : ""}</div>
    `;

    $$(".qx-input", this.mount).forEach((input) => {
      input.addEventListener("change", () => this.selectAnswer(Number(input.value)));
    });
    $("#qCheck", this.mount)?.addEventListener("click", () => this.checkAnswer());
    this.renderNav();
    this.renderSide();
  }

  selectAnswer(index) {
    const i = this.current;
    if (this.checked[i]) return;
    const a = this.answers[i];
    if (this.isMultiple(i)) this.answers[i] = a.includes(index) ? a.filter((x) => x !== index) : [...a, index];
    else {
      this.answers[i] = [index];
      if (this.instant) this.checked[i] = true;
    }
    if (this.answers[i].length) this.skipped[i] = false;
    this.persist();
    this.renderQuestion();
    $(`.qx-input[value="${index}"]:not(:disabled)`, this.mount)?.focus({ preventScroll: true });
  }

  checkAnswer() {
    if (!this.answers[this.current].length) return;
    this.checked[this.current] = true;
    this.persist();
    this.renderQuestion();
  }

  /** Leaving a question without an answer marks it as skipped. */
  goTo(index) {
    if (index !== this.current && !this.answers[this.current].length) this.skipped[this.current] = true;
    this.current = index;
    this.persist();
    this.renderQuestion();
  }

  skipQuestion() {
    const i = this.current;
    if (this.answers[i].length) return;
    this.skipped[i] = true;
    let next = i + 1;
    if (next >= this.questions.length) {
      next = this.answers.findIndex((a, k) => !a.length && !this.skipped[k]);
      if (next === -1) { next = i; showToast("تم تخطي السؤال", "fa-forward"); }
    }
    this.current = next;
    this.persist();
    this.renderQuestion();
  }

  renderNav() {
    const nav = $("#qNav", this.mount);
    const isLast = this.current === this.questions.length - 1;
    nav.innerHTML = `
      <button type="button" class="btn btn-ghost" id="qPrev" ${this.current === 0 ? "disabled" : ""}>
        <i class="fa-solid fa-arrow-right"></i> السابق
      </button>
      <button type="button" class="btn btn-ghost" id="qSkip" ${this.answers[this.current].length ? "disabled" : ""}>
        <i class="fa-solid fa-forward"></i> Skip Question
      </button>
      <button type="button" class="btn btn-primary" id="qNext">
        ${isLast ? "Submit Quiz" : "التالي"} <i class="fa-solid fa-arrow-left"></i>
      </button>
    `;
    $("#qPrev", nav).addEventListener("click", () => this.goTo(this.current - 1));
    $("#qSkip", nav).addEventListener("click", () => this.skipQuestion());
    $("#qNext", nav).addEventListener("click", () => {
      if (isLast) this.submitQuiz();
      else this.goTo(this.current + 1);
    });
  }

  /** Colour of a question in the navigator while solving (never leaks unchecked results). */
  navState(i) {
    if (this.answers[i].length) return this.checked[i] && !this.isRight(i) ? "wrong" : "answered";
    return this.skipped[i] ? "skipped" : "unanswered";
  }

  renderSide() {
    const side = $("#qSide", this.mount);
    const c = this.counts();
    const stat = (label, value) => `<div class="qx-stat"><b>${value}</b><span>${label}</span></div>`;
    side.innerHTML = `
      <div class="qx-stats">
        ${stat("Total Questions", c.total)}
        ${stat("Answered Questions", c.answered)}
        ${stat("Unanswered Questions", c.unanswered)}
        ${stat("Skipped Questions", c.skipped)}
      </div>
      <h4>Question Navigator</h4>
      <div class="qx-map" dir="ltr">
        ${this.questions.map((_, i) => `<button type="button" class="qx-num ${this.navState(i)} ${i === this.current ? "current" : ""}" data-go="${i}" aria-label="السؤال ${i + 1}: ${this.navState(i)}">${i + 1}</button>`).join("")}
      </div>
      <div class="qx-legend">
        <span><i class="qx-dot answered"></i> مجاب</span>
        <span><i class="qx-dot wrong"></i> خاطئ</span>
        <span><i class="qx-dot unanswered"></i> غير مجاب</span>
        <span><i class="qx-dot skipped"></i> متخطى</span>
      </div>
      <label class="qx-toggle"><input type="checkbox" id="qInstant" ${this.instant ? "checked" : ""}> التصحيح الفوري</label>
      <button type="button" class="btn btn-primary btn-block" id="qSubmit">Submit Quiz</button>
    `;
    $$("[data-go]", side).forEach((b) => b.addEventListener("click", () => {
      this.goTo(Number(b.dataset.go));
      if (window.matchMedia("(max-width: 900px)").matches) $("#qCard", this.mount).scrollIntoView({ block: "center" });
    }));
    $("#qInstant", side).addEventListener("change", (e) => {
      this.instant = e.target.checked;
      Store.set(QUIZ_INSTANT_KEY, this.instant);
      this.renderQuestion();
    });
    $("#qSubmit", side).addEventListener("click", () => this.submitQuiz());
  }

  submitQuiz() {
    const c = this.counts();
    const open = c.skipped + c.unanswered;
    if (open && !window.confirm(`لديك ${open} سؤال دون إجابة. هل تريد إنهاء الاختبار؟`)) return;
    this.finished = true;
    this.persist();
    if (this.storageKey) {
      const pct = Math.round((c.correct / c.total) * 100);
      Store.set(this.storageKey, Math.max(Store.get(this.storageKey, 0), pct));
      Store.set(`${this.storageKey}_last`, { pct, correctCount: c.correct, total: c.total, at: Date.now() });
    }
    this.saveToHistory(Date.now());
    this.renderResult();
    this.mount.scrollIntoView({ block: "start" });
  }

  /* ---------- history ---------- */
  /** نسخة مستقلة من المحاولة كما ظهرت للمستخدم وقت الاختبار. */
  snapshot(finishedAt) {
    const c = this.counts();
    return {
      ...this.meta,
      id: this.attemptId,
      title: this.title,
      finishedAt,
      counts: c,
      pct: Math.round((c.correct / c.total) * 100),
      questions: this.questions.map((q, i) => ({
        question: q.question,
        options: q.options,
        correct: this.correctList(i),
        type: this.isMultiple(i) ? "multiple" : "single",
        lecture: q._lecture,
        answer: this.answers[i],
        status: this.status(i)
      }))
    };
  }

  saveToHistory(finishedAt) {
    const saved = QuizHistory.save(this.snapshot(finishedAt));
    this.unsavedAt = saved ? null : finishedAt;
    this.persist();
    if (!saved) showToast("تعذر حفظ المحاولة في السجل. احذف محاولات قديمة ثم أعد تحميل الصفحة", "fa-triangle-exclamation");
  }

  /* ---------- results ---------- */
  renderResult() {
    const c = this.counts();
    const pct = Math.round((c.correct / c.total) * 100);
    const perf = performanceMessage(pct);
    const circumference = 2 * Math.PI * 78;
    const offset = circumference - (pct / 100) * circumference;
    const stat = (label, value, cls = "") => `<div class="result-stat ${cls}"><div class="rs-val">${value}</div><div class="rs-label">${label}</div></div>`;

    this.mount.innerHTML = `
      <div class="quiz-shell">
        <div class="quiz-card quiz-result page-enter">
          <div class="result-ring">
            <svg viewBox="0 0 180 180">
              <circle class="ring-bg" cx="90" cy="90" r="78"></circle>
              <circle class="ring-fg" cx="90" cy="90" r="78" stroke-dasharray="${circumference}" stroke-dashoffset="${circumference}"></circle>
            </svg>
            <div class="result-ring-inner">
              <span class="rpct">${pct}%</span>
              <span class="rlabel">النتيجة النهائية</span>
            </div>
          </div>
          <span class="badge ${perf.cls}"><i class="fa-solid ${perf.icon}"></i> ${perf.label}</span>
          <h3 style="margin-top:16px;">اكتمل الاختبار!</h3>
          <p class="perf-msg">${escapeHtml(this.title)}</p>
          <div class="result-stats">
            ${stat("Total Questions", c.total)}
            ${stat("Answered Questions", c.answered)}
            ${stat("Correct Answers", c.correct, "ok")}
            ${stat("Wrong Answers", c.wrong, "bad")}
            ${stat("Skipped Questions", c.skipped)}
            ${stat("Unanswered Questions", c.unanswered)}
            ${stat("Final Score", `<bdi dir="ltr">${c.correct} / ${c.total}</bdi>`)}
          </div>
          <div class="result-actions">
            <button type="button" class="btn btn-accent" id="qReview"><i class="fa-solid fa-magnifying-glass"></i> Review Answers</button>
            <button type="button" class="btn btn-primary" id="qRetry"><i class="fa-solid fa-rotate-right"></i> إعادة الاختبار</button>
            ${QuizHistory.get(this.attemptId) ? `<a class="btn btn-ghost" href="history.html"><i class="fa-solid fa-clock-rotate-left"></i> سجل الاختبارات</a>` : ""}
            <a class="btn btn-ghost" href="javascript:history.back()"><i class="fa-solid fa-arrow-right"></i> رجوع</a>
          </div>
        </div>
      </div>
    `;
    requestAnimationFrame(() => {
      const ring = $(".ring-fg", this.mount);
      if (ring) ring.style.strokeDashoffset = String(offset);
    });
    $("#qReview", this.mount).addEventListener("click", () => this.renderReview("all"));
    $("#qRetry", this.mount).addEventListener("click", () => {
      this.reset();
      this.persist();
      this.render();
    });
  }

  /* ---------- review mode (only reachable from the result screen) ---------- */
  renderReview(filter) {
    if (!this.finished) return;
    const c = this.counts();
    const filters = [
      ["all", "All Questions", c.total],
      ["correct", "Correct Answers", c.correct],
      ["wrong", "Wrong Answers", c.wrong],
      ["skipped", "Skipped Questions", c.skipped],
      ["unanswered", "Unanswered Questions", c.unanswered]
    ];
    const shown = this.questions.map((_, i) => i).filter((i) => filter === "all" || this.status(i) === filter);

    this.mount.innerHTML = `
      <div class="quiz-shell page-enter">
        <div class="qx-review-head">
          <button type="button" class="btn btn-ghost btn-sm" id="qBack"><i class="fa-solid fa-arrow-right"></i> العودة للنتيجة</button>
          <strong>Review Answers — <bdi dir="ltr">${c.correct} / ${c.total}</bdi></strong>
        </div>
        <div class="qx-filters">
          ${filters.map(([key, label, n]) => `<button type="button" class="btn btn-sm ${key === filter ? "btn-primary" : "btn-ghost"}" data-filter="${key}" aria-pressed="${key === filter}">${label} (${n})</button>`).join("")}
        </div>
        <div class="qx-map qx-review-map" dir="ltr">
          ${shown.map((i) => `<button type="button" class="qx-num ${this.status(i) === "correct" ? "answered" : this.status(i)}" data-jump="${i}">${i + 1}</button>`).join("")}
        </div>
        ${shown.length ? shown.map((i, pos) => {
          const s = QUIZ_STATUS[this.status(i)];
          return `
          <article class="quiz-card qx-review-card" id="qxReview${i}" tabindex="-1">
            <div class="qx-review-top">
              <span class="quiz-question-num">السؤال ${i + 1} من ${c.total}</span>
              <span class="badge ${s.badge}"><i class="fa-solid ${s.icon}"></i> ${s.label}</span>
            </div>
            <h3 class="quiz-question" dir="auto">${escapeHtml(this.questions[i].question)}</h3>
            <div class="quiz-options">${this.optionMarkup(i, true, true)}</div>
            <p class="qx-summary">إجابتك: <bdi>${escapeHtml(this.answerText(i, this.answers[i]))}</bdi></p>
            <p class="qx-summary">الإجابة الصحيحة: <bdi>${escapeHtml(this.answerText(i, this.correctList(i)))}</bdi></p>
            <div class="qx-review-nav">
              <button type="button" class="btn btn-ghost btn-sm" ${pos ? `data-jump="${shown[pos - 1]}"` : "disabled"}>السابق</button>
              <button type="button" class="btn btn-ghost btn-sm" ${pos < shown.length - 1 ? `data-jump="${shown[pos + 1]}"` : "disabled"}>التالي</button>
            </div>
          </article>`;
        }).join("") : `<div class="empty-state"><i class="fa-solid fa-filter"></i><h4>لا توجد أسئلة ضمن هذا التصنيف</h4></div>`}
      </div>
    `;

    $("#qBack", this.mount).addEventListener("click", () => this.renderResult());
    $$("[data-filter]", this.mount).forEach((b) => b.addEventListener("click", () => this.renderReview(b.dataset.filter)));
    $$("[data-jump]", this.mount).forEach((b) => b.addEventListener("click", () => {
      const card = $(`#qxReview${b.dataset.jump}`, this.mount);
      card.scrollIntoView({ behavior: "smooth", block: "start" });
      card.focus({ preventScroll: true });
    }));
    this.mount.scrollIntoView({ block: "start" });
  }
}

/** Shallow-clones questions (options order kept stable/deterministic on purpose,
 *  so re-marking correctness stays reliable across renders). */
function shuffleOptionsPreserved(questions) {
  return questions.map((q) => ({
    question: q.question,
    options: [...q.options],
    correct: Array.isArray(q.correct) ? [...new Set(q.correct)] : q.correct,
    type: q.type,
    _lecture: q._lecture
  }));
}

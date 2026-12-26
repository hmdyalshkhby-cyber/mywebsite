/* ==========================================================================
   history.js — history.html: قائمة المحاولات ومراجعة محاولة (للقراءة فقط)
   يعيد استخدام دوال العرض في QuizEngine (quiz.js) دون تشغيل الاختبار.
   ========================================================================== */

const HISTORY_TYPES = { lecture: "اختبار محاضرة", comprehensive: "اختبار شامل", language: "اختبار لغة" };
const historyFilters = { query: "", category: "", sort: "newest" };

const formatDate = (ts) => new Intl.DateTimeFormat("ar-EG-u-nu-latn-ca-gregory", { dateStyle: "medium", timeStyle: "short" }).format(ts);
const openCount = (r) => r.counts.skipped + r.counts.unanswered;
const contextLine = (r) => [HISTORY_TYPES[r.type], r.categoryTitle, r.lectureTitle].filter(Boolean).map(escapeHtml).join("، ");
const timeTag = (ts) => `<time datetime="${new Date(ts).toISOString()}">${formatDate(ts)}</time>`;

/** بحث مرن: يتجاهل التشكيل واختلاف الهمزات وحالة الأحرف. */
const normalizeText = (s) => String(s || "").toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");

function countChips(r) {
  return `
    <ul class="hx-counts">
      <li class="ok"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> صحيحة: <b>${r.counts.correct}</b></li>
      <li class="bad"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i> خاطئة: <b>${r.counts.wrong}</b></li>
      <li><i class="fa-solid fa-circle-minus" aria-hidden="true"></i> متروكة: <b>${openCount(r)}</b></li>
    </ul>`;
}

function scoreRing(r) {
  const level = r.pct >= 70 ? "high" : r.pct >= 50 ? "mid" : "low";
  return `<div class="hx-score ${level}" style="--pct:${Number(r.pct)}"><bdi dir="ltr">${Number(r.pct)}%</bdi></div>`;
}

/* ---------- list ---------- */
function renderHistoryList() {
  const mount = $("#historyMount");
  const all = QuizHistory.list();
  renderBreadcrumbs([{ label: "الرئيسية", href: "index.html" }, { label: "سجل الاختبارات" }]);
  $("#historyTitle").textContent = "سجل الاختبارات";
  $("#historySub").textContent = "نتائجك وإجاباتك السابقة، محفوظة في هذا المتصفح على جهازك.";

  if (!all.length) {
    mount.innerHTML = `
      <div class="empty-state page-enter">
        <i class="fa-solid fa-clock-rotate-left"></i>
        <h4>لم تحل أي اختبار حتى الآن</h4>
        <p>عند إنهاء أي اختبار ستظهر نتيجته وإجاباتك هنا تلقائيًا.</p>
        <a class="btn btn-primary" href="quiz.html"><i class="fa-solid fa-play"></i> ابدأ اختبارًا</a>
      </div>`;
    return;
  }

  const average = Math.round(all.reduce((s, r) => s + r.pct, 0) / all.length);
  const best = Math.max(...all.map((r) => r.pct));
  const categories = new Map(all.map((r) => [r.categoryKey, r.categoryTitle]));
  if (!categories.has(historyFilters.category)) historyFilters.category = "";
  const stat = (label, value) => `<div class="hx-stat"><dt>${label}</dt><dd><bdi dir="ltr">${value}</bdi></dd></div>`;
  const option = (value, label, selected) => `<option value="${escapeHtml(value)}" ${value === selected ? "selected" : ""}>${escapeHtml(label)}</option>`;

  mount.innerHTML = `
    <div class="page-enter">
      <dl class="hx-summary">
        ${stat("الاختبارات المحلولة", all.length)}
        ${stat("متوسط النتائج", `${average}%`)}
        ${stat("أعلى نتيجة", `${best}%`)}
      </dl>
      <div class="hx-toolbar">
        <input type="search" id="hxSearch" placeholder="ابحث باسم الاختبار..." aria-label="ابحث باسم الاختبار" value="${escapeHtml(historyFilters.query)}">
        <select id="hxCategory" aria-label="تصفية حسب المادة أو القسم">
          ${option("", "كل المواد والأقسام", historyFilters.category)}
          ${[...categories].map(([k, t]) => option(k, t, historyFilters.category)).join("")}
        </select>
        <select id="hxSort" aria-label="ترتيب النتائج">
          ${[["newest", "الأحدث أولًا"], ["oldest", "الأقدم أولًا"], ["best", "الأعلى نسبة"], ["worst", "الأقل نسبة"]].map(([v, t]) => option(v, t, historyFilters.sort)).join("")}
        </select>
        <button type="button" class="btn btn-ghost hx-danger" id="hxClear"><i class="fa-solid fa-trash-can"></i> حذف السجل كله</button>
      </div>
      <p class="hx-result-count" id="hxCount" aria-live="polite"></p>
      <div id="hxList" class="hx-list"></div>
    </div>`;

  const draw = () => {
    const q = normalizeText(historyFilters.query.trim());
    const sorters = {
      newest: (a, b) => b.finishedAt - a.finishedAt,
      oldest: (a, b) => a.finishedAt - b.finishedAt,
      best: (a, b) => b.pct - a.pct || b.finishedAt - a.finishedAt,
      worst: (a, b) => a.pct - b.pct || b.finishedAt - a.finishedAt
    };
    const shown = all
      .filter((r) => !historyFilters.category || r.categoryKey === historyFilters.category)
      .filter((r) => !q || normalizeText(r.title).includes(q))
      .sort(sorters[historyFilters.sort]);

    $("#hxCount").textContent = `المعروض: ${shown.length} من ${all.length}`;
    $("#hxList").innerHTML = shown.length ? shown.map((r) => `
      <article class="hx-item">
        ${scoreRing(r)}
        <div class="hx-body">
          <h3><a class="hx-open" href="history.html?attempt=${encodeURIComponent(r.id)}">${escapeHtml(r.title)}</a></h3>
          <p class="hx-meta">${contextLine(r)}</p>
          <p class="hx-meta">${timeTag(r.finishedAt)}، النتيجة: <bdi dir="ltr">${r.counts.correct} / ${r.counts.total}</bdi></p>
          ${countChips(r)}
        </div>
        <button type="button" class="btn-icon hx-delete" data-delete="${escapeHtml(r.id)}" aria-label="حذف محاولة ${escapeHtml(r.title)}" title="حذف المحاولة"><i class="fa-solid fa-trash-can"></i></button>
      </article>`).join("")
      : `<div class="empty-state"><i class="fa-solid fa-magnifying-glass-minus"></i><h4>لا توجد اختبارات مطابقة</h4><p>غيّر كلمة البحث أو اختر قسمًا آخر.</p></div>`;

    $$("[data-delete]", mount).forEach((b) => b.addEventListener("click", () => {
      if (!window.confirm("هل تريد حذف هذه المحاولة من السجل؟")) return;
      QuizHistory.remove(b.dataset.delete);
      showToast("تم حذف المحاولة", "fa-trash-can");
      renderHistoryList();
    }));
  };

  $("#hxSearch").addEventListener("input", (e) => { historyFilters.query = e.target.value; draw(); });
  $("#hxCategory").addEventListener("change", (e) => { historyFilters.category = e.target.value; draw(); });
  $("#hxSort").addEventListener("change", (e) => { historyFilters.sort = e.target.value; draw(); });
  $("#hxClear").addEventListener("click", () => {
    if (!window.confirm(`سيتم حذف جميع المحاولات (${all.length}) نهائيًا. هل أنت متأكد؟`)) return;
    QuizHistory.clear();
    showToast("تم حذف سجل الاختبارات", "fa-trash-can");
    renderHistoryList();
  });
  draw();
}

/* ---------- review (read only) ---------- */
function renderAttempt(record, filter = "all") {
  const mount = $("#historyMount");
  // كائن عرض فقط: يرث دوال QuizEngine دون تشغيل المُنشئ (لا حفظ ولا تعديل)
  const view = Object.create(QuizEngine.prototype);
  view.questions = record.questions;
  view.answers = record.questions.map((q) => q.answer);

  renderBreadcrumbs([
    { label: "الرئيسية", href: "index.html" },
    { label: "سجل الاختبارات", href: "history.html" },
    { label: "مراجعة" }
  ]);
  $("#historyTitle").textContent = record.title;
  $("#historySub").textContent = "مراجعة محاولة سابقة (للقراءة فقط).";

  const c = record.counts;
  const perf = performanceMessage(record.pct);
  const filters = [["all", "كل الأسئلة", c.total], ["correct", "الصحيحة", c.correct], ["wrong", "الخاطئة", c.wrong], ["skipped", "المتخطاة", c.skipped], ["unanswered", "غير المجابة", c.unanswered]];
  const shown = record.questions.map((q, i) => ({ q, i })).filter(({ q }) => filter === "all" || q.status === filter);

  mount.innerHTML = `
    <div class="quiz-shell hx-review">
      <section class="quiz-card hx-result" aria-label="النتيجة النهائية">
        ${scoreRing(record)}
        <div class="hx-body">
          <span class="badge ${perf.cls}"><i class="fa-solid ${perf.icon}"></i> ${perf.label}</span>
          <h2>النتيجة النهائية: <bdi dir="ltr">${c.correct} / ${c.total}</bdi></h2>
          <p class="hx-meta">${contextLine(record)}</p>
          <p class="hx-meta">${timeTag(record.finishedAt)}</p>
          ${countChips(record)}
        </div>
      </section>
      <div class="qx-review-head">
        <a class="btn btn-ghost btn-sm" href="history.html"><i class="fa-solid fa-arrow-right"></i> العودة للسجل</a>
        <button type="button" class="btn btn-ghost btn-sm hx-danger" id="hxDeleteOne"><i class="fa-solid fa-trash-can"></i> حذف المحاولة</button>
      </div>
      <div class="qx-filters">
        ${filters.map(([k, label, n]) => `<button type="button" class="btn btn-sm ${k === filter ? "btn-primary" : "btn-ghost"}" data-filter="${k}" aria-pressed="${k === filter}">${label} (${n})</button>`).join("")}
      </div>
      ${shown.length ? shown.map(({ q, i }) => {
        const s = QUIZ_STATUS[q.status];
        const label = { correct: "صحيحة", wrong: "خاطئة", skipped: "تم تخطيها", unanswered: "لم تتم الإجابة" }[q.status];
        return `
        <article class="quiz-card qx-review-card">
          <div class="qx-review-top">
            <span class="quiz-question-num">السؤال ${i + 1} من ${c.total}${q.lecture ? `، ${escapeHtml(q.lecture)}` : ""}</span>
            <span class="badge ${s.badge}"><i class="fa-solid ${s.icon}"></i> ${label}</span>
          </div>
          <h3 class="quiz-question" dir="auto">${escapeHtml(q.question)}</h3>
          <div class="quiz-options">${view.optionMarkup(i, true, true)}</div>
          <p class="qx-summary">إجابتك: <bdi>${escapeHtml(view.answerText(i, q.answer))}</bdi></p>
          <p class="qx-summary">الإجابة الصحيحة: <bdi>${escapeHtml(view.answerText(i, q.correct))}</bdi></p>
        </article>`;
      }).join("") : `<div class="empty-state"><i class="fa-solid fa-filter"></i><h4>لا توجد أسئلة ضمن هذا التصنيف</h4></div>`}
    </div>`;

  $$("[data-filter]", mount).forEach((b) => b.addEventListener("click", () => {
    renderAttempt(record, b.dataset.filter);
    $(`[data-filter="${b.dataset.filter}"]`, mount).focus({ preventScroll: true });
  }));
  $("#hxDeleteOne").addEventListener("click", () => {
    if (!window.confirm("هل تريد حذف هذه المحاولة من السجل؟")) return;
    QuizHistory.remove(record.id);
    window.location.replace("history.html");
  });
}

function initHistoryPage() {
  if (!$("#historyPageRoot")) return;
  const id = getParam("attempt");
  const show = () => {
    if (!id) return renderHistoryList();
    const record = QuizHistory.get(id);
    if (record) return renderAttempt(record);
    renderBreadcrumbs([{ label: "الرئيسية", href: "index.html" }, { label: "سجل الاختبارات", href: "history.html" }, { label: "مراجعة" }]);
    $("#historyTitle").textContent = "المحاولة غير موجودة";
    $("#historySub").textContent = "ربما حُذفت من السجل.";
    $("#historyMount").innerHTML = `<a class="btn btn-primary" href="history.html">العودة للسجل</a>`;
  };
  show();
  // تحديث الصفحة عند تغيّر السجل من تبويب آخر أو عند الرجوع إليها
  window.addEventListener("storage", (e) => { if (e.key === null || e.key.startsWith(QuizHistory.PREFIX)) show(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) show(); });
}

document.addEventListener("DOMContentLoaded", initHistoryPage);

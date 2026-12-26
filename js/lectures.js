/* ==========================================================================
   lectures.js — sections.html (listing) + lecture.html (tabbed detail)
   ========================================================================== */

/* -------------------- sections.html -------------------- */
function initSectionsPage() {
  const root = $("#sectionsPageRoot");
  if (!root) return;
  const sectionId = getParam("section");

  if (!sectionId) {
    renderBreadcrumbs([{ label: "الرئيسية", href: "index.html" }, { label: "الأقسام" }]);
    $("#pageTitle").textContent = "جميع الأقسام التعليمية";
    $("#pageDesc").textContent = "اختر القسم الذي ترغب في دراسته لعرض المحاضرات الخاصة به.";
    const grid = $("#allSectionsGrid");
    grid.classList.remove("empty-hidden");
    grid.innerHTML = platformData.sections.map((s) => `
      <article class="section-card reveal stagger-item">
        <div class="section-card-top">
          <span class="section-number-ring" style="--pct:100"><span>${String(s.id).padStart(2, "0")}</span></span>
          <span class="section-icon-badge"><i class="fa-solid ${s.icon}"></i></span>
        </div>
        <h3>${escapeHtml(s.title)}</h3>
        <p>${escapeHtml(s.description)}</p>
        <div class="section-card-foot">
          <span class="lecture-count"><i class="fa-solid fa-book-open"></i> ${s.lectures.length} محاضرات</span>
          <a class="card-link" href="sections.html?section=${s.id}">عرض المحاضرات <i class="fa-solid fa-arrow-left"></i></a>
        </div>
      </article>
    `).join("");
    initScrollReveal();
    return;
  }

  const section = findSection(sectionId);
  if (!section) {
    $("#pageTitle").textContent = "القسم غير موجود";
    $("#pageDesc").textContent = "تعذر العثور على هذا القسم، تحقق من الرابط أو عد إلى الأقسام.";
    return;
  }

  renderBreadcrumbs([
    { label: "الرئيسية", href: "index.html" },
    { label: "الأقسام", href: "sections.html" },
    { label: section.title }
  ]);
  $("#pageTitle").textContent = section.title;
  $("#pageDesc").textContent = section.description;

  const list = $("#lectureList");
  list.classList.remove("empty-hidden");
  list.innerHTML = section.lectures.map((l) => `
    <a class="lecture-item reveal stagger-item" href="lecture.html?section=${section.id}&lecture=${l.id}">
      <span class="lecture-index">${String(l.id).padStart(2, "0")}</span>
      <span class="lecture-item-info">
        <h4>${escapeHtml(l.title)}</h4>
        <span><i class="fa-solid fa-clipboard-question"></i> ${l.quiz.length} أسئلة اختبار</span>
      </span>
      <i class="fa-solid fa-chevron-left"></i>
    </a>
  `).join("");

  const banner = $("#comprehensiveBanner");
  banner.classList.remove("empty-hidden");
  $("#comprehensiveLink", banner).href = `quiz.html?type=comprehensive&section=${section.id}`;
  $("#comprehensiveCount", banner).textContent = sectionComprehensiveQuiz(section).length;

  initScrollReveal();
}

/* -------------------- lecture.html -------------------- */
function initLecturePage() {
  const root = $("#lecturePageRoot");
  if (!root) return;
  const sectionId = getParam("section");
  const lectureId = getParam("lecture");
  const section = findSection(sectionId);
  const lecture = section ? findLecture(sectionId, lectureId) : null;

  if (!section || !lecture) {
    $("#lectureTitle").textContent = "المحاضرة غير موجودة";
    $("#lectureSub").textContent = "تحقق من الرابط أو عد إلى قائمة المحاضرات.";
    $("#lectureShell").classList.add("empty-hidden");
    return;
  }

  renderBreadcrumbs([
    { label: "الرئيسية", href: "index.html" },
    { label: "الأقسام", href: "sections.html" },
    { label: section.title, href: `sections.html?section=${section.id}` },
    { label: lecture.title }
  ]);
  $("#lectureTitle").textContent = lecture.title;
  $("#lectureSub").textContent = section.title;
  setLastVisitedLecture(section.id, lecture.id, section.title, lecture.title);

  /* Content tab */
  $("#tabContentPanel .lecture-text-content").textContent = lecture.content;

  /* PDF */
  $("#pdfOpenBtn").href = lecture.pdfUrl;

  /* Important points — hide entirely when empty */
  const pointsPanelNavBtn = $('[data-tab="points"]');
  if (!lecture.importantPoints || lecture.importantPoints.length === 0) {
    $("#tabPointsPanel").classList.add("empty-hidden");
    if (pointsPanelNavBtn) pointsPanelNavBtn.classList.add("empty-hidden");
  } else {
    $("#pointsList").innerHTML = lecture.importantPoints.map((p, i) => `
      <div class="point-item">
        <span class="point-bullet">${i + 1}</span>
        <p>${escapeHtml(p)}</p>
      </div>
    `).join("");
  }

  /* Vocabulary */
  renderVocabulary($("#vocabMount"), lecture.vocabulary);

  /* Flashcards */
  renderFlashcards($("#flashcardsMount"), lecture.flashcards);

  /* Quiz tab link */
  $("#lectureQuizBtn").href = `quiz.html?type=lecture&section=${section.id}&lecture=${lecture.id}`;
  $("#lectureQuizCount").textContent = lecture.quiz.length;

  /* Prev / Next lecture nav */
  const idx = section.lectures.findIndex((l) => String(l.id) === String(lecture.id));
  const prev = section.lectures[idx - 1];
  const next = section.lectures[idx + 1];
  const prevBtn = $("#prevLectureBtn");
  const nextBtn = $("#nextLectureBtn");
  if (prev) { prevBtn.href = `lecture.html?section=${section.id}&lecture=${prev.id}`; prevBtn.classList.remove("empty-hidden"); }
  else prevBtn.classList.add("empty-hidden");
  if (next) { nextBtn.href = `lecture.html?section=${section.id}&lecture=${next.id}`; nextBtn.classList.remove("empty-hidden"); }
  else nextBtn.classList.add("empty-hidden");

  initLectureTabs();

  const requestedTab = getParam("tab");
  if (requestedTab) activateTab(requestedTab);
}

function initLectureTabs() {
  $$(".lecture-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });
}
function activateTab(tab) {
  $$(".lecture-tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $$(".lecture-panel").forEach((p) => p.classList.toggle("active", p.id === `tab${capitalize(tab)}Panel`));
}
function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

/* -------------------- languages.html -------------------- */
function initLanguagesPage() {
  const root = $("#languagesPageRoot");
  if (!root) return;
  renderBreadcrumbs([{ label: "الرئيسية", href: "index.html" }, { label: "Languages" }]);

  const grid = $("#languagesGrid");
  grid.innerHTML = platformData.languages.lectures.map((l) => `
    <article class="section-card reveal stagger-item" style="text-align:center;">
      <div class="lang-flag" style="margin:0 auto 16px;">${l.flag}</div>
      <h3>${escapeHtml(l.title)}</h3>
      <p>اختبار تفاعلي مخصص لتعلم أساسيات ${escapeHtml(l.title)} — ${l.quiz.length} أسئلة اختيار من متعدد.</p>
      <div class="section-card-foot" style="justify-content:center;">
        <a class="btn btn-primary btn-sm" href="quiz.html?type=language&lang=${l.id}">
          <i class="fa-solid fa-play"></i> ابدأ الاختبار
        </a>
      </div>
    </article>
  `).join("");
  initScrollReveal();
}

document.addEventListener("DOMContentLoaded", () => {
  initSectionsPage();
  initLecturePage();
  initLanguagesPage();
});

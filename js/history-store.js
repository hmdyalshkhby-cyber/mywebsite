/* ==========================================================================
   history-store.js — طبقة تخزين سجل الاختبارات (LocalStorage).
   كل محاولة تُحفظ في مفتاح مستقل: masar_history:<id>
   وتحتوي على نسخة كاملة من الأسئلة والإجابات وقت الاختبار، فلا تتأثر
   بأي تعديل لاحق على data.js.
   لنقل التخزين إلى خادم لاحقًا يكفي تغيير هذا الملف.
   ========================================================================== */

const QuizHistory = (() => {
  const PREFIX = "masar_history:";
  const VERSION = 1;

  const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  function get(id) {
    const r = Store.get(PREFIX + id);
    return r && r.id === id && r.counts && Array.isArray(r.questions) ? r : null;
  }

  function list() {
    const items = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key.startsWith(PREFIX)) continue;
        const record = get(key.slice(PREFIX.length));
        if (record) items.push(record);
      }
    } catch (e) { /* storage unavailable */ }
    return items.sort((a, b) => b.finishedAt - a.finishedAt);
  }

  /** يعيد true إذا كانت المحاولة محفوظة (الآن أو من قبل). لا يكرر الحفظ أبدًا. */
  function save(record) {
    try {
      const key = PREFIX + record.id;
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, JSON.stringify({ version: VERSION, ...record }));
      }
      return true;
    } catch (e) { return false; }
  }

  function remove(id) {
    try { localStorage.removeItem(PREFIX + id); } catch (e) { /* ignore */ }
  }

  function clear() {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
    } catch (e) { /* ignore */ }
  }

  return { PREFIX, newId, get, list, save, remove, clear };
})();

(function () {
  'use strict';

  var app = document.getElementById('app');
  var status = '';
  var confirmClear = false;
  var onBack = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function plural(n, one, few, many) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  function p2(n) { return (n < 10 ? '0' : '') + n; }

  function starsFor(pct) { return pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0; }

  function starsHtml(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += i < n ? '★' : '<span class="off">★</span>';
    return '<span class="st-cell" aria-label="Звёзд: ' + n + ' из 3">' + s + '</span>';
  }

  function row(r) {
    var d = new Date(r.ts);
    var date = p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear();
    var time = p2(d.getHours()) + ':' + p2(d.getMinutes());
    var sub = esc(r.section || 'Все разделы');
    if (r.topics && r.topics.length) sub += ': ' + esc(r.topics.join(', '));
    if (r.review) sub += ' <span class="tag">работа над ошибками</span>';
    var pct = typeof r.pct === 'number' ? r.pct : (r.total ? Math.round(r.correct / r.total * 100) : 0);
    var stars = typeof r.stars === 'number' ? r.stars : starsFor(pct);
    return '<tr><td>' + date + '</td><td>' + time + '</td><td>' + esc(r.subject) + '</td><td class="sub-cell">' + sub +
      '</td><td class="num">' + r.total + '</td><td class="num">' + r.correct + '</td><td class="num">' + pct + '%</td><td>' +
      starsHtml(stars) + '</td></tr>';
  }

  function render() {
    var list = QuizResults.all().slice().sort(function (a, b) { return Date.parse(b.ts) - Date.parse(a.ts); });
    var summary = '';
    if (list.length) {
      var sum = 0;
      list.forEach(function (r) { sum += r.total ? r.correct / r.total * 100 : 0; });
      summary = '<div class="sub">' + list.length + ' ' + plural(list.length, 'викторина', 'викторины', 'викторин') +
        ' · средний результат ' + Math.round(sum / list.length) + '%</div>';
    }

    var body = list.length
      ? '<div class="table-wrap"><table class="results"><thead><tr><th>Дата</th><th>Время</th><th>Предмет</th>' +
        '<th>Раздел / тема</th><th class="num">Вопросов</th><th class="num">Верно</th><th class="num">%</th><th>Оценка</th></tr></thead><tbody>' +
        list.map(row).join('') + '</tbody></table></div>'
      : '<div class="empty">Пока нет результатов — пройди викторину!</div>';

    app.innerHTML =
      '<div class="card start">' +
      '<div><button class="link" data-act="stats-back">← К викторине</button><h1>Моя статистика</h1>' + summary + '</div>' +
      body +
      '<div class="foot"><span id="status" role="status">' + esc(status) + '</span>' +
      '<div class="actions">' +
      '<button class="btn ghost" data-act="export"' + (list.length ? '' : ' disabled') + '>⬇ Скачать копию</button>' +
      '<button class="btn ghost" data-act="import">⬆ Загрузить</button>' +
      '<button class="btn ghost" data-act="clear"' + (list.length ? '' : ' disabled') + '>Очистить</button>' +
      '<input type="file" id="file" accept=".json,application/json" hidden></div></div></div>' +
      (confirmClear
        ? '<div class="modal-overlay"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
          '<h2 id="modal-title">Очистить статистику?</h2><p>Все результаты будут удалены. Сначала можно скачать копию.</p>' +
          '<div class="actions"><button class="btn" id="stay" data-act="clear-cancel">Отмена</button>' +
          '<button class="btn ghost" data-act="clear-confirm">Удалить всё</button></div></div></div>'
        : '');
    if (confirmClear) document.getElementById('stay').focus();
  }

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    switch (el.dataset.act) {
      case 'stats-back': if (onBack) onBack(); else location.href = 'index.html'; break;
      case 'export': QuizResults.exportFile(); break;
      case 'import': document.getElementById('file').click(); break;
      case 'clear': confirmClear = true; render(); break;
      case 'clear-cancel': confirmClear = false; render(); break;
      case 'clear-confirm':
        QuizResults.clear(); confirmClear = false; status = 'Статистика очищена'; render(); break;
    }
  });

  app.addEventListener('change', function (e) {
    if (e.target.id !== 'file' || !e.target.files.length) return;
    QuizResults.importFile(e.target.files[0], function (err, added) {
      status = err ? err : 'Загружено новых результатов: ' + added;
      render();
    });
  });

  document.addEventListener('keydown', function (e) {
    if (confirmClear && e.key === 'Escape') { confirmClear = false; render(); }
  });

  window.QuizStats = {
    show: function (back) { onBack = back; confirmClear = false; status = ''; render(); }
  };

  // standalone stats.html (no quiz app on the page)
  if (!window.QUIZZES) render();
})();

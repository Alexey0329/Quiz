(function () {
  'use strict';

  var QUIZZES = window.QUIZZES || [];
  var app = document.getElementById('app');
  var MAX_COUNT = 30;
  var PRESETS = [5, 10, 15, 20];
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

  var state = {
    screen: 'start',
    quizIdx: 0,
    sectionId: 'all',
    topics: [], // selected topic titles within the section; empty = all topics
    count: 10,
    questions: [], // current round: [{q, options:[{id,text}], }]
    index: 0,
    stars: 0,
    answered: null, // {chosen, correct} once the current question is answered
    wrong: [], // original question objects answered wrongly in this round
    gotPlus: false,
    isReview: false, // current round is "repeat mistakes"
    confirmExit: false, // "interrupt the quiz?" dialog is open
  };

  // ---------- helpers ----------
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

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function currentQuiz() { return QUIZZES[state.quizIdx]; }

  function pool() {
    var quiz = currentQuiz();
    if (!quiz) return [];
    var out = [];
    quiz.sections.forEach(function (s) {
      if (state.sectionId === 'all' || s.id === state.sectionId) out = out.concat(s.questions);
    });
    if (state.sectionId !== 'all' && state.topics.length) {
      out = out.filter(function (q) { return state.topics.indexOf(q.topic) >= 0; });
    }
    return out;
  }

  function currentSection() {
    var quiz = currentQuiz();
    if (!quiz) return null;
    for (var i = 0; i < quiz.sections.length; i++) {
      if (quiz.sections[i].id === state.sectionId) return quiz.sections[i];
    }
    return null;
  }

  // ordered unique topics of a section: [{title, n}]
  function sectionTopics(section) {
    var out = [], seen = {};
    section.questions.forEach(function (q) {
      if (!q.topic) return;
      if (seen[q.topic] === undefined) { seen[q.topic] = out.length; out.push({ title: q.topic, n: 0 }); }
      out[seen[q.topic]].n++;
    });
    return out;
  }

  function clampCount() {
    var max = Math.min(MAX_COUNT, pool().length);
    if (!(state.count >= 1)) state.count = Math.min(10, max);
    if (state.count > max) state.count = max;
  }

  function optClass(text) {
    if (text.length > 110) return 'xlong';
    return '';
  }

  function starsFor(pct) { return pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0; }

  function saveResult() {
    if (!window.QuizResults) return;
    var total = state.questions.length;
    var sec = currentSection();
    var pct = total ? Math.round((state.stars / total) * 100) : 0;
    QuizResults.add({
      ts: new Date().toISOString(),
      subject: currentQuiz().subject,
      section: sec ? sec.title : 'Все разделы',
      topics: sec ? state.topics.slice() : [],
      review: state.isReview,
      total: total,
      correct: state.stars,
      pct: pct,
      stars: starsFor(pct),
    });
  }

  function startRound(questions, isReview) {
    state.isReview = !!isReview;
    state.questions = shuffle(questions).map(function (q) {
      return { q: q, options: shuffle(q.options) };
    });
    state.index = 0;
    state.stars = 0;
    state.answered = null;
    state.wrong = [];
    state.gotPlus = false;
    state.confirmExit = false;
    state.screen = 'question';
    render();
  }

  // ---------- start screen ----------
  function renderStart() {
    clampCount();
    var quiz = currentQuiz();
    var total = pool().length;

    var tiles = QUIZZES.map(function (qz, i) {
      var ico = qz.icon || qz.subject.charAt(0);
      return '<button class="tile' + (i === state.quizIdx ? ' sel' : '') + '" data-act="quiz" data-i="' + i + '">' +
        '<span class="tick">✓</span><div class="ico">' + esc(ico) + '</div>' +
        '<div class="name">' + esc(qz.subject) + '</div></button>';
    }).join('');

    var chips = '<button class="chip' + (state.sectionId === 'all' ? ' sel' : '') + '" data-act="section" data-id="all">Все разделы</button>' +
      quiz.sections.map(function (s) {
        return '<button class="chip' + (s.id === state.sectionId ? ' sel' : '') + '" data-act="section" data-id="' + esc(s.id) + '">' + esc(s.title) + '</button>';
      }).join('');

    var topicRow = '';
    var sec = currentSection();
    var topics = sec ? sectionTopics(sec) : [];
    if (topics.length > 1) {
      topicRow = '<div class="label">Тема</div><div class="chips topics">' +
        '<button class="chip' + (state.topics.length ? '' : ' sel') + '" data-act="topic" data-t="all">Все темы</button>' +
        topics.map(function (t, i) {
          return '<button class="chip' + (state.topics.indexOf(t.title) >= 0 ? ' sel' : '') + '" data-act="topic" data-t="' + i + '">' +
            esc(t.title) + ' <span class="n">' + t.n + '</span></button>';
        }).join('') + '</div>';
    }

    var counts = PRESETS.map(function (n) {
      return '<button class="count' + (n === state.count ? ' sel' : '') + '" data-act="count" data-n="' + n + '"' + (n > total ? ' disabled' : '') + '>' + n + '</button>';
    }).join('');

    app.innerHTML =
      '<div class="card start">' +
      '<div class="start-head"><div><h1>Давай сыграем в викторину!</h1><div class="sub">Выбери, что хочешь повторить.</div>' +
      '<button class="link stats-link" data-act="stats">📊 Моя статистика</button></div>' +
      '<button class="theme-btn" data-act="theme" aria-label="' + THEME_LABELS[themeMode()] + '" title="' + THEME_LABELS[themeMode()] + '">' +
      THEME_GLYPHS[themeMode()] + '</button></div>' +
      '<div class="label">1 · Выбери тему</div><div class="tiles">' + tiles + '</div>' +
      '<div class="label">Раздел</div><div class="chips">' + chips + '</div>' + topicRow +
      '<div class="label">2 · Сколько вопросов?</div>' +
      '<div class="counts">' + counts +
      '<label class="custom"><span>или введи своё число</span>' +
      '<input id="custom" type="number" inputmode="numeric" min="1" max="' + Math.min(MAX_COUNT, total) + '" value="' + state.count + '">' +
      '<small>1–' + Math.min(MAX_COUNT, total) + '</small></label></div>' +
      '<div class="foot"><span id="summary"></span>' +
      '<button class="btn big" id="go" data-act="start">Начать викторину →</button></div>' +
      '</div>';
    updateSummary();
  }

  function updateSummary() {
    var el = document.getElementById('summary');
    if (!el) return;
    var quiz = currentQuiz();
    el.innerHTML = '<b>' + esc(quiz.subject) + '</b> · ' + state.count + ' ' + plural(state.count, 'вопрос', 'вопроса', 'вопросов');
    var go = document.getElementById('go');
    if (go) go.disabled = !(state.count >= 1);
    var btns = app.querySelectorAll('.count');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('sel', Number(btns[i].dataset.n) === state.count);
    }
  }

  // ---------- diagram (bar chart as inline SVG) ----------
  var PALETTE = ['#f6a6c1', '#9fa3d9', '#cfe6a0', '#fdb97d', '#8fd19e', '#fff59d', '#7fd0f5'];

  function svgLabel(text, x, y, anchor, cls, centerY) {
    var s = String(text), words = s.split(' ');
    var half = Math.ceil(words.length / 2);
    var lines = words.length > 1 && s.length > 9 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [s];
    if (centerY && lines.length > 1) y -= 7;
    return lines.map(function (ln, i) {
      return '<text class="' + cls + '" x="' + x + '" y="' + (y + i * 15) + '" text-anchor="' + anchor + '">' + esc(ln) + '</text>';
    }).join('');
  }

  function renderVisual(v) {
    var n = v.values.length;
    var max = Math.max.apply(null, v.values);
    var step = max <= 6 ? 1 : max <= 12 ? 2 : max <= 30 ? 5 : 10;
    var top = Math.ceil(max / step) * step;
    var horiz = v.orientation === 'horizontal';
    var plain = !!v.hideValues; // no scale at all, bars only
    var icons = v.icons || [];
    var W = 520, H, s = '', i, k, g = '', bars = '', txt = '';
    function fill(i) { return PALETTE[i % PALETTE.length]; }
    function dot(x, y) { return '<circle class="dot" cx="' + x + '" cy="' + y + '" r="3.5"/>'; }

    if (horiz) {
      var x0 = 160, x1 = W - 28, rowH = 52, bh = 32, y0 = 16;
      var axisY = y0 + n * rowH;
      H = plain ? axisY + 6 : axisY + 56;
      for (i = 0; i < n; i++) {
        var y = y0 + i * rowH + (rowH - bh) / 2;
        var xe = x0 + (v.values[i] / top) * (x1 - x0);
        bars += '<rect class="col" fill="' + fill(i) + '" x="' + x0 + '" y="' + y + '" width="' + (xe - x0) + '" height="' + bh + '"/>';
        if (icons[i]) txt += '<text class="ico" x="22" y="' + (y + bh / 2 + 8) + '" text-anchor="middle">' + esc(icons[i]) + '</text>';
        txt += svgLabel(v.labels[i], icons[i] ? 44 : 14, y + bh / 2 + 4, 'start', 'lbl', true);
        if (!plain) {
          g += '<line class="guide" x1="' + xe + '" y1="' + (y + bh / 2) + '" x2="' + xe + '" y2="' + axisY + '"/>';
          txt += '<text class="val" x="' + (xe + 8) + '" y="' + (y + bh / 2 + 6) + '">' + v.values[i] + '</text>';
        }
      }
      s += g + bars + txt;
      s += '<line class="axis" x1="' + x0 + '" y1="' + (y0 - 4) + '" x2="' + x0 + '" y2="' + axisY + '"/>';
      if (!plain) {
        s += '<line class="axis" x1="' + x0 + '" y1="' + axisY + '" x2="' + (x1 + 14) + '" y2="' + axisY + '"/>' +
          '<polygon class="arrow" points="' + (x1 + 20) + ',' + axisY + ' ' + (x1 + 11) + ',' + (axisY - 4) + ' ' + (x1 + 11) + ',' + (axisY + 4) + '"/>';
        for (k = 0; k <= top; k += step) {
          var tx = x0 + (k / top) * (x1 - x0);
          s += dot(tx, axisY) + '<text class="tick" x="' + tx + '" y="' + (axisY + 20) + '" text-anchor="middle">' + k + '</text>';
        }
        if (v.xTitle) s += '<text class="ttl" x="' + ((x0 + x1) / 2) + '" y="' + (axisY + 46) + '" text-anchor="middle">' + esc(v.xTitle) + '</text>';
      }
    } else {
      var left = 72, right = W - 24, base = 228, ceil = 30;
      var colW = (right - left) / n, bw = Math.min(64, colW * 0.62);
      H = 330;
      for (i = 0; i < n; i++) {
        var h = (v.values[i] / top) * (base - ceil);
        var cx = left + colW * i + colW / 2;
        bars += '<rect class="col" fill="' + fill(i) + '" x="' + (cx - bw / 2) + '" y="' + (base - h) + '" width="' + bw + '" height="' + h + '"/>';
        if (!plain) {
          g += '<line class="guide" x1="' + left + '" y1="' + (base - h) + '" x2="' + cx + '" y2="' + (base - h) + '"/>';
          txt += '<text class="val" x="' + cx + '" y="' + (base - h - 8) + '" text-anchor="middle">' + v.values[i] + '</text>';
        }
        if (icons[i]) txt += '<text class="ico" x="' + cx + '" y="' + (base + 30) + '" text-anchor="middle">' + esc(icons[i]) + '</text>';
        txt += svgLabel(v.labels[i], cx, base + (icons[i] ? 50 : 24), 'middle', 'lbl');
      }
      s += g + bars + txt;
      s += '<line class="axis" x1="' + left + '" y1="' + (ceil - 14) + '" x2="' + left + '" y2="' + base + '"/>' +
        '<polygon class="arrow" points="' + left + ',' + (ceil - 22) + ' ' + (left - 4) + ',' + (ceil - 13) + ' ' + (left + 4) + ',' + (ceil - 13) + '"/>' +
        '<line class="axis" x1="' + left + '" y1="' + base + '" x2="' + right + '" y2="' + base + '"/>';
      for (k = 0; k <= top; k += step) {
        var gy = base - (k / top) * (base - ceil);
        s += dot(left, gy) + '<text class="tick" x="' + (left - 10) + '" y="' + (gy + 5) + '" text-anchor="end">' + k + '</text>';
      }
      if (v.yTitle) s += '<text class="ttl" transform="translate(18 ' + ((base + ceil) / 2) + ') rotate(-90)" text-anchor="middle">' + esc(v.yTitle) + '</text>';
      if (v.xTitle) s += '<text class="ttl" x="' + ((left + right) / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(v.xTitle) + '</text>';
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Диаграмма">' + s + '</svg>';
  }

  // ---------- question screen ----------
  function renderQuestion() {
    var item = state.questions[state.index];
    var total = state.questions.length;
    var a = state.answered;
    var pct = ((state.index + (a ? 1 : 0)) / total) * 100;

    var opts = item.options.map(function (o, i) {
      var cls = 'opt ' + optClass(o.text);
      var badge = LETTERS[i];
      var extra = '';
      if (a) {
        if (o.id === item.q.correct && o.id === a.chosen) { cls += ' ok'; badge = '✓'; }
        else if (o.id === a.chosen) { cls += ' bad'; badge = '✕'; }
        else if (o.id === item.q.correct) { cls += ' reveal'; }
        else cls += ' dim';
        extra = ' disabled';
      }
      return '<button class="' + cls + '" data-act="answer" data-id="' + esc(o.id) + '"' + extra + '>' +
        '<span class="badge">' + badge + '</span><span>' + esc(o.text) + '</span></button>';
    }).join('');

    var fb = '';
    if (a) {
      var last = state.index === total - 1;
      var correctText = '';
      item.options.forEach(function (o) { if (o.id === item.q.correct) correctText = o.text; });
      var detail = item.q.explanation || ('Правильный ответ: ' + correctText);
      fb = '<div class="fb ' + (a.correct ? 'good' : 'warn') + '" role="status">' +
        '<div class="icon">' + (a.correct ? '✓' : '!') + '</div>' +
        '<div class="msg"><b>' + (a.correct ? 'Правильно! Молодец!' : 'Почти! Хорошая попытка!') + '</b>' +
        (a.correct && !item.q.explanation ? '' : '<span>' + esc(detail) + '</span>') + '</div>' +
        '<button class="btn' + (a.correct ? ' green' : '') + '" id="next" data-act="next">' +
        (last ? 'Посмотреть результат →' : 'Следующий вопрос →') + '</button></div>';
    }

    app.innerHTML =
      '<div class="card">' +
      '<div class="top"><button class="menu-btn" data-act="menu" aria-label="В меню">← <span>В меню</span></button>' +
      '<div class="num">Вопрос ' + (state.index + 1) + ' из ' + total + '</div>' +
      '<div class="bar"><div style="width:' + pct + '%"></div></div>' +
      '<div class="stars' + (a && a.correct ? ' pulse' : '') + '">★ ' + state.stars +
      (a && a.correct ? ' <span class="plus">+1</span>' : '') + '</div></div>' +
      '<div class="prompt">' + esc(item.q.prompt) + '</div>' +
      (item.q.code ? '<div class="code-wrap"><pre class="code"><code>' + esc(item.q.code) + '</code></pre></div>' : '') +
      (item.q.visual ? '<div class="visual">' + renderVisual(item.q.visual) + '</div>' : '') +
      '<div class="options">' + opts + '</div>' + fb + '</div>' +
      (state.confirmExit
        ? '<div class="modal-overlay"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
          '<h2 id="modal-title">Прервать викторину?</h2>' +
          '<p>Твой прогресс будет потерян.</p>' +
          '<div class="actions"><button class="btn" id="stay" data-act="exit-cancel">Остаться</button>' +
          '<button class="btn ghost" data-act="exit-confirm">Выйти в меню</button></div></div></div>'
        : '');

    if (state.confirmExit) {
      document.getElementById('stay').focus();
    } else if (a) {
      var next = document.getElementById('next');
      if (next) next.focus();
    }
  }

  function answer(id) {
    if (state.answered) return;
    var item = state.questions[state.index];
    var ok = id === item.q.correct;
    if (ok) state.stars++; else state.wrong.push(item.q);
    state.answered = { chosen: id, correct: ok };
    renderQuestion();
  }

  function next() {
    if (!state.answered) return;
    if (state.index >= state.questions.length - 1) {
      state.screen = 'finish';
      saveResult();
    } else {
      state.index++;
      state.answered = null;
    }
    render();
  }

  // ---------- finish screen ----------
  function confetti() {
    var colors = ['#fedd00', '#00bd4d', '#0171da', '#00e2ec', '#fbc02d'];
    var out = '';
    for (var i = 0; i < 18; i++) {
      var left = i % 2 ? 'left:' + (3 + Math.random() * 25) + '%' : 'right:' + (3 + Math.random() * 25) + '%';
      var size = 10 + Math.round(Math.random() * 10);
      out += '<i style="' + left + ';top:' + (5 + Math.random() * 80) + '%;width:' + size + 'px;height:' + (i % 3 ? size : size / 2) +
        'px;background:' + colors[i % colors.length] + ';border-radius:' + (i % 4 === 0 ? '50%' : '0') +
        ';transform:rotate(' + Math.round(Math.random() * 90) + 'deg)"></i>';
    }
    return '<div class="confetti" aria-hidden="true">' + out + '</div>';
  }

  function renderFinish() {
    var total = state.questions.length;
    var right = state.stars;
    var wrong = total - right;
    var pct = total ? (right / total) * 100 : 0;
    var high = pct >= 70;
    var filled = starsFor(pct);
    var stars = '';
    for (var i = 0; i < 3; i++) stars += i < filled ? '★' : '<span class="off">★</span>';

    var title = high ? 'Викторина завершена!' : 'Хорошая попытка!';
    var sub = high ? 'Отличная работа — ты настоящий знаток!' : 'Каждая попытка делает тебя сильнее. Давай потренируем сложные вопросы.';

    var extra = high
      ? '<div class="pills"><span class="pill g">✓ ' + right + ' ' + plural(right, 'верный', 'верных', 'верных') + '</span>' +
        (wrong ? '<span class="pill r">✕ ' + wrong + ' повторить</span>' : '') + '</div>'
      : '<div class="meter"><div style="width:' + pct + '%"></div></div>';

    var again = '<button class="btn" data-act="again">↻ ' + (high ? 'Играть снова' : 'Попробовать снова') + '</button>';
    var review = wrong
      ? '<button class="btn' + (high ? ' ghost' : '') + '" data-act="review">' + (high ? 'Разобрать ошибки' : 'Повторить ошибки') + '</button>'
      : '';
    var actions = high ? again + review : (review || '') + (review ? again.replace('class="btn"', 'class="btn ghost"') : again);

    app.innerHTML =
      '<div class="card finish">' + (high ? confetti() : '') +
      '<div class="result"><div class="st" aria-label="Звёзд: ' + filled + ' из 3">' + stars + '</div>' +
      '<h2>' + title + '</h2><p>' + sub + '</p>' +
      '<div class="score"><span class="n">' + right + '</span><span class="of">/ ' + total + '</span></div>' +
      extra + '<div class="actions">' + actions + '</div>' +
      '<button class="link" data-act="home">К выбору темы</button></div></div>';
  }

  function render() {
    if (!QUIZZES.length) {
      app.innerHTML = '<div class="card start"><h1>Нет викторин</h1><div class="sub">Добавь JSON-файл в папку quizzes и запусти build.cmd.</div></div>';
      return;
    }
    if (state.screen === 'stats' && window.QuizStats) {
      QuizStats.show(function () { state.screen = 'start'; render(); });
    } else if (state.screen === 'question') renderQuestion();
    else if (state.screen === 'finish') renderFinish();
    else renderStart();
    window.scrollTo(0, 0);
  }

  // ---------- events ----------
  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    switch (el.dataset.act) {
      case 'quiz':
        state.quizIdx = Number(el.dataset.i); state.sectionId = 'all'; state.topics = []; renderStart(); break;
      case 'section':
        state.sectionId = el.dataset.id; state.topics = []; renderStart(); break;
      case 'topic':
        if (el.dataset.t === 'all') { state.topics = []; }
        else {
          var sec = currentSection();
          var t = sec && sectionTopics(sec)[Number(el.dataset.t)];
          if (t) {
            var at = state.topics.indexOf(t.title);
            if (at >= 0) state.topics.splice(at, 1); else state.topics.push(t.title);
          }
        }
        renderStart(); break;
      case 'count':
        state.count = Number(el.dataset.n);
        document.getElementById('custom').value = state.count;
        updateSummary(); break;
      case 'start':
        clampCount();
        startRound(sample(pool(), state.count));
        break;
      case 'answer': answer(el.dataset.id); break;
      case 'next': next(); break;
      case 'stats': state.screen = 'stats'; render(); break;
      case 'theme': cycleTheme(); break;
      case 'again':
        startRound(sample(pool(), state.questions.length)); break;
      case 'review':
        startRound(state.wrong.slice(), true); break;
      case 'menu':
        state.confirmExit = true; renderQuestion(); break;
      case 'exit-cancel':
        state.confirmExit = false; renderQuestion(); break;
      case 'exit-confirm':
        state.confirmExit = false;
        /* falls through */
      case 'home':
        state.screen = 'start'; render(); break;
    }
  });

  app.addEventListener('input', function (e) {
    if (e.target.id !== 'custom') return;
    var max = Math.min(MAX_COUNT, pool().length);
    var n = parseInt(e.target.value, 10);
    if (isNaN(n)) { state.count = 0; }
    else { state.count = Math.max(1, Math.min(max, n)); }
    updateSummary();
  });

  app.addEventListener('change', function (e) {
    if (e.target.id === 'custom') { clampCount(); e.target.value = state.count; updateSummary(); }
  });

  document.addEventListener('keydown', function (e) {
    if (state.screen === 'question' && state.confirmExit) {
      if (e.key === 'Escape') { state.confirmExit = false; renderQuestion(); }
      return;
    }
    if (state.screen !== 'question' || state.answered || e.ctrlKey || e.altKey || e.metaKey) return;
    var key = e.key.toUpperCase();
    var idx = '1234'.indexOf(key);
    if (idx < 0) idx = 'ABCD'.indexOf(key);
    var item = state.questions[state.index];
    if (idx >= 0 && item && item.options[idx]) answer(item.options[idx].id);
  });

  function sample(arr, n) { return shuffle(arr).slice(0, n); }

  // ---------- theme: auto (system) -> light -> dark ----------
  // index.html sets data-theme early (before first paint); this keeps it in sync afterwards.
  var THEME_KEY = 'quiz-theme';
  var THEME_COLORS = { light: '#f2f3fc', dark: '#10131a' }; // surface-container-low, for <meta name="theme-color">
  var THEME_LABELS = { auto: 'Тема: как в системе', light: 'Тема: светлая', dark: 'Тема: тёмная' };
  var THEME_GLYPHS = { auto: '◐', light: '☀', dark: '☾' };
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function themeMode() {
    try {
      var m = localStorage.getItem(THEME_KEY);
      return m === 'light' || m === 'dark' ? m : 'auto';
    } catch (e) { return 'auto'; }
  }

  function applyTheme() {
    var mode = themeMode();
    var dark = mode === 'dark' || (mode === 'auto' && !!darkQuery && darkQuery.matches);
    var theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
  }

  function cycleTheme() {
    var order = ['auto', 'light', 'dark'];
    var nextMode = order[(order.indexOf(themeMode()) + 1) % order.length];
    try {
      if (nextMode === 'auto') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, nextMode);
    } catch (e) { /* storage unavailable: theme still applies for this session */ }
    applyTheme();
    if (state.screen === 'start') renderStart();
    var btn = app.querySelector('.theme-btn');
    if (btn) btn.focus();
  }

  if (darkQuery) {
    var onSystemTheme = function () { if (themeMode() === 'auto') applyTheme(); };
    if (darkQuery.addEventListener) darkQuery.addEventListener('change', onSystemTheme);
    else if (darkQuery.addListener) darkQuery.addListener(onSystemTheme);
  }
  applyTheme();

  render();
})();

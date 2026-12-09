(function () {
  'use strict';

  var KEY = 'quiz.results.v1';

  function all() {
    try {
      var list = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function save(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function add(record) {
    record.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    var list = all();
    list.push(record);
    return save(list);
  }

  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }

  var cap = window.Capacitor;
  var isNative = !!(cap && cap.isNativePlatform && cap.isNativePlatform());

  function downloadLink(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // Android WebView ignores <a download>, so inside the app: write a file and open the share sheet.
  function exportNative(name, json) {
    var fsys = cap.Plugins.Filesystem, share = cap.Plugins.Share;
    return fsys.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' })
      .then(function (r) { return share.share({ title: name, files: [r.uri] }); });
  }

  function exportFile() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    var name = 'quiz-results-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.json';
    var json = JSON.stringify(all(), null, 1);
    if (isNative && cap.Plugins && cap.Plugins.Filesystem && cap.Plugins.Share) {
      exportNative(name, json).catch(function () { /* share sheet dismissed */ });
      return;
    }
    var blob = new Blob([json], { type: 'application/json' });
    var file = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch(function () { downloadLink(blob, name); });
      return;
    }
    downloadLink(blob, name);
  }

  function valid(r) {
    return r && typeof r === 'object' && typeof r.id === 'string' && !isNaN(Date.parse(r.ts)) &&
      typeof r.subject === 'string' && typeof r.total === 'number' && typeof r.correct === 'number';
  }

  // cb(errorMessage | null, addedCount)
  function importFile(file, cb) {
    var reader = new FileReader();
    reader.onerror = function () { cb('Не удалось прочитать файл', 0); };
    reader.onload = function () {
      var data;
      try { data = JSON.parse(String(reader.result).replace(/^﻿/, '')); }
      catch (e) { cb('Файл не является корректным JSON', 0); return; }
      if (!Array.isArray(data) || !data.every(valid)) { cb('Неверный формат файла результатов', 0); return; }
      var list = all(), seen = {}, added = 0;
      list.forEach(function (r) { seen[r.id] = true; });
      data.forEach(function (r) {
        if (!seen[r.id]) { seen[r.id] = true; list.push(r); added++; }
      });
      list.sort(function (a, b) { return Date.parse(a.ts) - Date.parse(b.ts); });
      if (!save(list)) { cb('Не удалось сохранить данные в браузере', 0); return; }
      cb(null, added);
    };
    reader.readAsText(file, 'utf-8');
  }

  // Offline cache for the hosted web version (not in the Android app, not on file://)
  if (!isNative && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* ignore */ });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    });
  }

  window.QuizResults = { all: all, add: add, clear: clear, exportFile: exportFile, importFile: importFile };
})();

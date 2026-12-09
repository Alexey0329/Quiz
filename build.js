// Bundles quizzes/*.json into js/quizzes.data.js so index.html works from file://
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dir = path.join(__dirname, 'quizzes');
const out = path.join(__dirname, 'js', 'quizzes.data.js');
const quizzes = [];
let warnings = 0;
const warn = (msg) => { warnings++; console.warn('WARN: ' + msg); };

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    warn(`${file}: cannot parse (${e.message})`);
    continue;
  }
  const sections = [];
  for (const s of data.sections || []) {
    const questions = [];
    for (const t of s.topics || []) {
      for (const q of t.questions || []) {
        const ids = (q.options || []).map((o) => o.id);
        if (!q.prompt || ids.length < 2) { warn(`${file} ${q.id}: missing prompt or options`); continue; }
        if (!ids.includes(q.correct_option_id)) { warn(`${file} ${q.id}: correct_option_id not in options`); continue; }
        const v = q.visual;
        if (v && !(Array.isArray(v.labels) && Array.isArray(v.values) && v.labels.length === v.values.length && v.values.every((n) => typeof n === 'number'))) {
          warn(`${file} ${q.id}: invalid visual (labels/values mismatch), ignored`);
        }
        const item = {
          id: q.id,
          topic: t.title,
          prompt: q.prompt,
          options: q.options.map((o) => ({ id: o.id, text: o.text })),
          correct: q.correct_option_id,
          explanation: q.explanation || '',
        };
        if (v && Array.isArray(v.labels) && Array.isArray(v.values) && v.labels.length === v.values.length) item.visual = v;
        questions.push(item);
      }
    }
    if (questions.length) sections.push({ id: s.id, title: s.title, questions });
  }
  if (!sections.length) { warn(`${file}: no valid questions`); continue; }
  quizzes.push({
    file,
    title: data.title,
    subject: data.subject || data.title,
    icon: data.icon || '',
    instructions: data.instructions || '',
    sections,
  });
}

fs.writeFileSync(out, 'window.QUIZZES = ' + JSON.stringify(quizzes, null, 1) + ';\n', 'utf8');
for (const q of quizzes) {
  const n = q.sections.reduce((a, s) => a + s.questions.length, 0);
  console.log(`${q.file}: ${q.sections.length} sections, ${n} questions`);
}
// Stamp the service-worker cache version with a hash of everything that is shipped
const hash = crypto.createHash('sha1');
for (const f of ['index.html', 'manifest.webmanifest', 'css/styles.css', 'js/app.js', 'js/results.js', 'js/stats.js', 'js/quizzes.data.js']) {
  hash.update(fs.readFileSync(path.join(__dirname, f)));
}
const version = hash.digest('hex').slice(0, 8);
const swPath = path.join(__dirname, 'sw.js');
fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`), 'utf8');

// Copy the web app to www/ (Capacitor webDir and PWA deploy folder)
const www = path.join(__dirname, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www);
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'fonts', 'icons']) {
  fs.cpSync(path.join(__dirname, f), path.join(www, f), { recursive: true });
}

console.log(`Done: ${quizzes.length} quiz file(s), ${warnings} warning(s) -> js/quizzes.data.js, www/ (sw version ${version})`);

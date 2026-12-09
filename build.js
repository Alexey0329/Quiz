// Bundles quizzes/*.json into js/quizzes.data.js so index.html works from file://
// Usage: node build.js [--variant=kids|adult]  (or VARIANT env var; default kids)
// A quiz file belongs to the variant named by its top-level "audience" field (default "kids").
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VARIANTS = { kids: { name: 'Викторина' }, adult: { name: 'Квиз' } };
const arg = process.argv.find((a) => a.startsWith('--variant='));
const variant = (arg ? arg.slice('--variant='.length) : process.env.VARIANT) || 'kids';
if (!VARIANTS[variant]) {
  console.error(`Unknown variant "${variant}" (expected: ${Object.keys(VARIANTS).join(', ')})`);
  process.exit(1);
}
const appName = VARIANTS[variant].name;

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
  if ((data.audience || 'kids') !== variant) { console.log(`skip ${file} (audience: ${data.audience || 'kids'})`); continue; }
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
        if (typeof q.code === 'string' && q.code.trim()) item.code = q.code;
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

fs.writeFileSync(out, `window.APP = ${JSON.stringify({ variant, name: appName })};\nwindow.QUIZZES = ` + JSON.stringify(quizzes, null, 1) + ';\n', 'utf8');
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

// Per-variant branding goes into the www/ copy only; the source files keep the default (kids) name
const brand = (file, fn) => {
  const p = path.join(www, file);
  fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8')), 'utf8');
};
brand('index.html', (t) => t
  .replace(/(apple-mobile-web-app-title" content=")[^"]*/, `$1${appName}`)
  .replace(/<title>[^<]*<\/title>/, `<title>${appName}</title>`));
brand('manifest.webmanifest', (t) => t
  .replace(/("name": ")[^"]*/, `$1${appName}`)
  .replace(/("short_name": ")[^"]*/, `$1${appName}`));

console.log(`Done [${variant}]: ${quizzes.length} quiz file(s), ${warnings} warning(s) -> js/quizzes.data.js, www/ (sw version ${version})`);

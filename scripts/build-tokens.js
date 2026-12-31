#!/usr/bin/env node
/* يُولّد tokens.css من مصدر واحد docs/TOKENS.json (لا تعديل يدوي للملف المولّد) */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const t = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'TOKENS.json'), 'utf8'));
const c = { ...t.color.storeDefaults, ...t.color.semanticFixed };
const lines = [
  '/* HARES Design Tokens — ملف مولّد من docs/TOKENS.json عبر scripts/build-tokens.js */',
  ':root {'
];
for (const [k, v] of Object.entries(c)) lines.push(`  ${k}: ${v};`);
lines.push(`  --font-sans: ${t.typography.family};`);
for (const [k, v] of Object.entries(t.typography.scale)) lines.push(`  --fs-${k}: ${v};`);
for (const [i, n] of t.space.scale.entries()) lines.push(`  --space-${n}: ${n * 0.25}rem;`);
lines.push(`  --touch: ${t.space.touchMinPx}px;`);
for (const [k, v] of Object.entries(t.radius)) lines.push(`  --radius-${k}: ${v};`);
for (const [k, v] of Object.entries(t.shadow)) lines.push(`  --shadow-${k}: ${v};`);
lines.push(`  --motion-fast: ${t.motion.durationMs.fast}ms;`);
lines.push(`  --motion-normal: ${t.motion.durationMs.normal}ms;`);
lines.push(`  --ease: ${t.motion.ease};`);
lines.push('}');
const out = lines.join('\n') + '\n';
for (const f of [path.join(root, 'tokens.css'), path.join(root, 'server', 'static', 'tokens.css')]) {
  fs.writeFileSync(f, out, 'utf8');
}
console.log('تم توليد tokens.css من docs/TOKENS.json:', Object.keys(c).length, 'لوناً');

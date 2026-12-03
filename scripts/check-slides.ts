// Deck checker (FR-004, FR-012). Usage: node scripts/check-slides.ts <deck.md> [built.html]
// Findings go to stderr, one per line; the last stdout line is the summary; exit 1 on any finding.
// Limits: at most 15 content slides (all slides minus first and last), at most 14 lines per `ts` block,
// and no remote http(s) host in `src=`, `href=` or CSS `url(...)` of the built HTML (host only is printed).
import { readFileSync } from 'node:fs';

const MAX_SLIDES = 15;
const MAX_CODE_LINES = 14;
const [deck, html] = process.argv.slice(2);
if (deck === undefined) throw new Error('usage: check-slides.ts <deck.md> [built.html]');

const findings: string[] = [];
const lines = readFileSync(deck, 'utf8').split(/\r?\n/);
// Front matter is a leading `---` ... `---` pair; it is not a slide separator.
let slides = 1;
let fence: { mark: string; line: number; ts: boolean; body: number } | undefined;
for (let i = lines[0] === '---' ? lines.indexOf('---', 1) + 1 : 0; i < lines.length; i++) {
  const text = lines[i] ?? '';
  const m = /^\s*(`{3,}|~{3,})\s*([\w-]*)/.exec(text);
  if (fence === undefined) {
    if (m?.[1] !== undefined) fence = { mark: m[1], line: i + 1, ts: /^(ts|typescript)$/i.test(m[2] ?? ''), body: 0 };
    else if (/^---\s*$/.test(text)) slides++;
  } else if (m?.[1] !== undefined && m[1].startsWith(fence.mark) && text.trim() === m[1]) {
    if (fence.ts && fence.body > MAX_CODE_LINES) findings.push(`${deck}:${fence.line}: ts block has ${fence.body} lines, limit ${MAX_CODE_LINES}`);
    fence = undefined;
  } else fence.body++;
}
const content = Math.max(slides - 2, 0);
if (content > MAX_SLIDES) findings.unshift(`${deck}: ${content} content slides, limit ${MAX_SLIDES}`);

if (html !== undefined) {
  const text = readFileSync(html, 'utf8').replaceAll(/<!--[\s\S]*?-->/g, '');
  const hosts = new Set<string>();
  for (const m of text.matchAll(/\b(?:src|href)\s*=\s*["']?(https?:\/\/[^/\s"'>?#]+)|url\(\s*["']?(https?:\/\/[^/\s"')?#]+)/gi)) {
    hosts.add(new URL(m[1] ?? m[2] ?? '').host);
  }
  for (const host of hosts) findings.push(`${html}: remote reference to ${host}`);
}

for (const f of findings) console.error(f);
console.log(`slides: ${content} content slide(s), ${findings.length} finding(s)`);
if (findings.length > 0) process.exitCode = 1;

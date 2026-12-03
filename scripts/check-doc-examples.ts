// Documentation example checker (SC-011, research R17).
// Usage: node scripts/check-doc-examples.ts [file.md ...]   (default: README.md, docs/guides/*.md and docs/slides/*.md)
// Every fenced `ts` block is compiled as its own ES module against the built declarations: the
// package resolves itself by name (`@dnmitev/stralfors-sdk`, `/helpers`) through its `exports`,
// so run `npm run build` first. Top-level await and `declare const` context lines are allowed.
// Each failing block is printed as `<file>:<fence line>` followed by its diagnostics.
import { existsSync, globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

interface Block {
  file: string;
  line: number;
  code: string;
}

const files = process.argv.slice(2);
if (files.length === 0) files.push(...['README.md'].filter((f) => existsSync(f)), ...globSync('docs/guides/*.md').toSorted(), ...globSync('docs/slides/*.md').toSorted());

const blocks: Block[] = [];
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  let fence: { mark: string; ts: boolean; line: number; body: string[] } | undefined;
  lines.forEach((text, i) => {
    const m = /^\s*(`{3,}|~{3,})\s*([\w-]*)/.exec(text);
    if (fence === undefined) {
      if (m?.[1] !== undefined) fence = { mark: m[1], ts: /^(ts|typescript)$/i.test(m[2] ?? ''), line: i + 1, body: [] };
    } else if (m?.[1] !== undefined && m[1].startsWith(fence.mark) && m[2] === '' && text.trim() === m[1]) {
      if (fence.ts) blocks.push({ file, line: fence.line, code: fence.body.join('\n') });
      fence = undefined;
    } else fence.body.push(text);
  });
}

// Virtual sources live in the repository root so the package's self-reference resolves to dist.
const virtual = new Map(blocks.map((b, i) => [resolve(`__doc_example_${i}.mts`), b]));
const options: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ES2023,
  lib: ['lib.es2023.d.ts'],
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  types: ['node'],
};
const host = ts.createCompilerHost(options);
const { getSourceFile, fileExists, readFile } = host;
// `export {}` keeps a block without imports a module, so top-level await stays legal.
const source = (name: string): string | undefined => {
  const b = virtual.get(resolve(name));
  return b === undefined ? undefined : `${b.code}\nexport {};\n`;
};
host.getSourceFile = (name, lang, ...rest) => {
  const text = source(name);
  return text === undefined ? getSourceFile.call(host, name, lang, ...rest) : ts.createSourceFile(name, text, lang, true);
};
host.fileExists = (name) => virtual.has(resolve(name)) || fileExists.call(host, name);
host.readFile = (name) => source(name) ?? readFile.call(host, name);

const program = ts.createProgram([...virtual.keys()], options, host);
const failed = new Map<Block, string[]>();
for (const d of ts.getPreEmitDiagnostics(program)) {
  const b = d.file === undefined ? undefined : virtual.get(resolve(d.file.fileName));
  if (b === undefined) {
    console.error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    process.exitCode = 1;
    continue;
  }
  const at = d.file !== undefined && d.start !== undefined ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : 0;
  failed.set(b, [...(failed.get(b) ?? []), `  line ${b.line + at}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`]);
}
for (const [b, messages] of failed) console.error(`${b.file}:${b.line}\n${messages.join('\n')}`);
if (failed.size > 0) process.exitCode = 1;
console.log(`docs: ${blocks.length} ts block(s) in ${files.length} file(s), ${failed.size} failing`);

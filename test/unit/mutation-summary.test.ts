import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { render, renderFile } from "../../scripts/mutation-summary.ts";

const FIXTURE = "test/fixtures/mutation-report.json";
type Report = Parameters<typeof render>[0];
const report = (): Report =>
  JSON.parse(readFileSync(FIXTURE, "utf8")) as Report;

const detailsOf = (out: string, file: string): string => {
  const start = out.indexOf(`<summary>${file}</summary>`);
  expect(start).toBeGreaterThan(-1);
  return out.slice(start, out.indexOf("</details>", start));
};

// Fixture totals: killed 9 (Killed+Timeout), survived 9, noCoverage 7 -> 36.00%.
// alpha 100.00%, gamma 60.00% (CompileError/RuntimeError/Ignored excluded), beta 12.50%.

describe("mutation summary: verdict and score", () => {
  it("SC-001: total below breakAt -> FAIL header with score", () => {
    const out = render(report(), { breakAt: 80, top: 10 });
    expect(out).toContain("## Mutation run: FAIL");
    expect(out).toContain("Score: 36.00% (break at 80%)");
  });

  it("SC-001: total at or above breakAt -> PASS header", () => {
    expect(render(report(), { breakAt: 36, top: 10 })).toContain(
      "## Mutation run: PASS",
    );
    expect(render(report(), { breakAt: 30, top: 10 })).not.toContain("FAIL");
  });

  it("FR-003: counts line treats Timeout as killed, excludes CompileError/RuntimeError/Ignored", () => {
    expect(render(report(), { breakAt: 80, top: 10 })).toContain(
      "Killed 9 · Survived 9 · No coverage 7",
    );
  });

  it("FR-003: file table rows carry per-file score and counts", () => {
    const out = render(report(), { breakAt: 80, top: 10 });
    expect(out).toContain("| File | Score | Killed | Survived | No coverage |");
    expect(out).toContain("| src/alpha.ts | 100.00% | 4 | 0 | 0 |");
    expect(out).toContain("| src/beta.ts | 12.50% | 2 | 8 | 6 |");
    expect(out).toContain("| src/gamma.ts | 60.00% | 3 | 1 | 1 |");
  });

  it("SC-001: file table sorted by score ascending", () => {
    const out = render(report(), { breakAt: 80, top: 10 });
    const at = (f: string) => out.indexOf(`| ${f} |`);
    expect(at("src/beta.ts")).toBeGreaterThan(-1);
    expect(at("src/beta.ts")).toBeLessThan(at("src/gamma.ts"));
    expect(at("src/gamma.ts")).toBeLessThan(at("src/alpha.ts"));
  });
});

describe("mutation summary: fallback", () => {
  const dir = mkdtempSync(join(tmpdir(), "mutsum-"));

  it("FR-001: renderFile on missing file -> no report produced", () => {
    const out = renderFile(join(dir, "missing.json"), { breakAt: 80, top: 10 });
    expect(out).toContain("## Mutation run: no report produced");
  });

  it("FR-001: renderFile on unparseable file -> no report produced", () => {
    const p = join(dir, "bad.json");
    writeFileSync(p, "not json {");
    const out = renderFile(p, { breakAt: 80, top: 10 });
    expect(out).toContain("## Mutation run: no report produced");
  });

  it("FR-003: renderFile on valid file renders the same as render", () => {
    expect(renderFile(FIXTURE, { breakAt: 80, top: 10 })).toBe(
      render(report(), { breakAt: 80, top: 10 }),
    );
  });
});

describe("mutation summary: survivor and uncovered details", () => {
  it("FR-003: Survived and No coverage under separate headings as line · mutator · replacement", () => {
    const d = detailsOf(
      render(report(), { breakAt: 80, top: 20 }),
      "src/gamma.ts",
    );
    const survived = d.indexOf("**Survived**");
    const uncovered = d.indexOf("**No coverage**");
    expect(survived).toBeGreaterThan(-1);
    expect(uncovered).toBeGreaterThan(survived);
    expect(d.indexOf("- 6 · BooleanLiteral · repl-S6")).toBeGreaterThan(
      survived,
    );
    expect(d.indexOf("- 7 · BlockStatement · repl-N7")).toBeGreaterThan(
      uncovered,
    );
  });

  it("FR-003: lines ascending within each heading", () => {
    const d = detailsOf(
      render(report(), { breakAt: 80, top: 20 }),
      "src/beta.ts",
    );
    const order = (tag: string, lines: number[]) =>
      lines.map((l) => d.indexOf(`- ${l} · `, d.indexOf(tag)));
    for (const idx of [
      order("**Survived**", [10, 20, 30, 40, 50, 60, 70, 80]),
      order("**No coverage**", [5, 15, 25, 35, 45, 55]),
    ]) {
      expect(idx.every((i) => i > -1)).toBe(true);
      expect(idx.toSorted((a, b) => a - b)).toEqual(idx);
    }
  });

  it("FR-003: list capped at top with +N more per heading", () => {
    const d = detailsOf(
      render(report(), { breakAt: 80, top: 3 }),
      "src/beta.ts",
    );
    expect(d).toContain("- 30 · ConditionalExpression · repl-S30");
    expect(d).not.toContain("repl-S40");
    expect(d).toContain("+5 more");
    expect(d).toContain("- 25 · StringLiteral · repl-N25");
    expect(d).not.toContain("repl-N35");
    expect(d).toContain("+3 more");
  });

  it("FR-003: no +N more when lists fit within top", () => {
    const out = render(report(), { breakAt: 80, top: 10 });
    expect(detailsOf(out, "src/gamma.ts")).not.toContain("more");
    expect(detailsOf(out, "src/beta.ts")).not.toContain("more");
  });

  it("FR-003: fully killed file has no details block", () => {
    expect(render(report(), { breakAt: 80, top: 10 })).not.toContain(
      "<summary>src/alpha.ts</summary>",
    );
  });
});

describe("mutation summary: size cap", () => {
  it("FR-001: 5,000-mutant report renders under 900 KiB", () => {
    const mutants = Array.from({ length: 5000 }, (_, i) => ({
      mutatorName: "ConditionalExpression",
      replacement: `${"x".repeat(600)}-${i}`,
      status: i % 2 ? "Survived" : "NoCoverage",
      location: { start: { line: i + 1, column: 1 } },
    }));
    const big = {
      thresholds: { high: 80, low: 60 },
      files: { "src/big.ts": { mutants } },
    } as unknown as Report;
    const out = render(big, { breakAt: 80, top: Number.MAX_SAFE_INTEGER });
    expect(out).toContain("## Mutation run: FAIL");
    expect(Buffer.byteLength(out)).toBeLessThan(900 * 1024);
  });
});

const mut = (status: string, line = 1, replacement = "r") => ({
  mutatorName: "M",
  replacement,
  status,
  location: { start: { line } },
});
const one = (mutants: ReturnType<typeof mut>[], path = "src/one.ts") =>
  ({ files: { [path]: { mutants } } }) as unknown as Report;

const line = (replacement: string): string => {
  const out = render(one([mut("Survived", 1, replacement)]), {
    breakAt: 80,
    top: 10,
  });
  return out.split("\n").find((l) => l.startsWith("- 1 · M · ")) ?? "";
};

const big = (): string =>
  render(
    one(
      Array.from({ length: 5000 }, (_, i) =>
        mut(
          i % 2 ? "Survived" : "NoCoverage",
          i + 1,
          `${"x".repeat(600)}-${i}`,
        ),
      ),
      "src/big.ts",
    ),
    {
      breakAt: 80,
      top: Number.MAX_SAFE_INTEGER,
    },
  );

const run = (...args: string[]): string =>
  execFileSync("node", ["scripts/mutation-summary.ts", ...args], {
    encoding: "utf8",
  });

describe("mutation summary: replacement escaping", () => {
  it("FR-003: backslash, backtick and pipe get a backslash", () => {
    expect(line("a\\b`c|d")).toBe("- 1 · M · a\\\\b\\`c\\|d");
  });

  it("FR-003: < becomes &lt;", () => {
    expect(line("<b>x</b>")).toBe("- 1 · M · &lt;b>x&lt;/b>");
  });

  it("FR-003: whitespace runs collapse to one space", () => {
    expect(line("a \n\t  b\r\nc")).toBe("- 1 · M · a b c");
  });

  it("FR-003: replacement over 200 chars is cut to 200 plus an ellipsis", () => {
    expect(line("y".repeat(250))).toBe(`- 1 · M · ${"y".repeat(200)}…`);
  });

  it("FR-003: replacement of exactly 200 chars is not cut", () => {
    expect(line("y".repeat(200))).toBe(`- 1 · M · ${"y".repeat(200)}`);
  });
});

describe("mutation summary: empty and ignored-only reports", () => {
  it("SC-001: {} -> PASS at 100.00%", () => {
    const out = render({}, { breakAt: 80, top: 10 });
    expect(out).toContain("## Mutation run: PASS");
    expect(out).toContain("Score: 100.00% (break at 80%)");
  });

  it("SC-001: file with no mutants -> PASS at 100.00%", () => {
    const out = render(one([]), { breakAt: 80, top: 10 });
    expect(out).toContain("## Mutation run: PASS");
    expect(out).toContain("| src/one.ts | 100.00% | 0 | 0 | 0 |");
  });

  it("FR-003: only Ignored/CompileError/RuntimeError -> 100.00%", () => {
    const out = render(
      one([mut("Ignored"), mut("CompileError"), mut("RuntimeError")]),
      { breakAt: 80, top: 10 },
    );
    expect(out).toContain("Score: 100.00%");
    expect(out).toContain("| src/one.ts | 100.00% | 0 | 0 | 0 |");
  });

  it("FR-003: Timeout counts as killed in the table", () => {
    const out = render(one([mut("Timeout"), mut("Survived")]), {
      breakAt: 80,
      top: 10,
    });
    expect(out).toContain("| src/one.ts | 50.00% | 1 | 1 | 0 |");
  });

  it("SC-001: equal scores sort by path", () => {
    const r = {
      files: {
        "src/b.ts": { mutants: [] },
        "src/a.ts": { mutants: [] },
        "src/c.ts": { mutants: [] },
      },
    } as Report;
    const out = render(r, { breakAt: 80, top: 10 });
    const at = (f: string) => out.indexOf(`| ${f} |`);
    expect(at("src/a.ts")).toBeGreaterThan(-1);
    expect(at("src/a.ts")).toBeLessThan(at("src/b.ts"));
    expect(at("src/b.ts")).toBeLessThan(at("src/c.ts"));
  });
});

describe("mutation summary: truncation footer", () => {
  const NOTE =
    "_Output truncated at 850 KiB; see the mutation-report artifact for the full report._\n";

  it("FR-001: over the cap -> header kept, </details> then the truncation note at the end", () => {
    const out = big();
    expect(out.startsWith("## Mutation run: FAIL")).toBe(true);
    expect(out.endsWith(NOTE)).toBe(true);
    expect(out.indexOf("</details>")).toBeGreaterThan(-1);
    expect(out.lastIndexOf("</details>")).toBeLessThan(out.indexOf(NOTE));
  });

  it("FR-001: under the cap -> no truncation note", () => {
    expect(render(report(), { breakAt: 80, top: 10 })).not.toContain(
      "Output truncated",
    );
  });
});

describe("mutation summary: CLI", () => {
  const dir = mkdtempSync(join(tmpdir(), "mutsum-cli-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("FR-001: --report --break --top are honoured", () => {
    const p = join(dir, "r.json");
    const mutants = Array.from({ length: 5 }, (_, i) =>
      mut("Survived", i + 1, `repl-${i + 1}`),
    );
    writeFileSync(p, JSON.stringify(one(mutants)));
    const out = run("--report", p, "--break", "50", "--top", "2");
    expect(out).toContain("## Mutation run: FAIL");
    expect(out).toContain("Score: 0.00% (break at 50%)");
    expect(out).toContain("repl-2");
    expect(out).not.toContain("repl-3");
    expect(out).toContain("+3 more");
  });

  it("FR-001: no --break -> thresholds.break from stryker.config.json", () => {
    const p = join(dir, "e.json");
    writeFileSync(p, "{}");
    const cfg = JSON.parse(readFileSync("stryker.config.json", "utf8")) as {
      thresholds: { break: number };
    };
    expect(run("--report", p)).toContain(`break at ${cfg.thresholds.break}%`);
  });

  it("FR-001: missing report -> exit 0 with no report produced", () => {
    expect(run("--report", join(dir, "nope.json"), "--break", "50")).toContain(
      "no report produced",
    );
  });
});

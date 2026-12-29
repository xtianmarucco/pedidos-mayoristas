import { inflateSync } from "node:zlib";

/** One `TJ` text run of a rendered PDF, positioned from the top-left corner of its page. */
export interface PdfTextRun {
  /** 1-based page number. */
  readonly page: number;
  readonly text: string;
  /** Distance from the left edge of the page, in points. */
  readonly x: number;
  /** Baseline distance from the top edge of the page, in points. */
  readonly y: number;
}

type Matrix = readonly [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** `m` applied first, then `n` (PDF row-vector convention: `m × n`). */
function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

function toMatrix(operands: ReadonlyArray<string>): Matrix {
  const [a, b, c, d, e, f] = operands.slice(-6).map(Number);
  return [a ?? 1, b ?? 0, c ?? 0, d ?? 1, e ?? 0, f ?? 0];
}

/** Decodes the hex strings of a `TJ` array (`[<4142> 30 <43>]`) as WinAnsi/Latin-1 text. */
function decodeTj(array: string): string {
  return [...array.matchAll(/<([0-9a-fA-F]*)>/g)]
    .map(([, hex]) => Buffer.from(hex ?? "", "hex").toString("latin1"))
    .join("");
}

/**
 * Test helper: extracts the text runs of a PDF rendered by `@react-pdf/renderer` with their page
 * positions. It understands only what react-pdf emits for the standard fonts (Flate content
 * streams, `q`/`Q`/`cm`/`Tm` and hex `TJ` arrays), which is enough to assert layout in tests.
 */
export function extractPdfText(pdf: Buffer, pageHeight = 841.890015): PdfTextRun[] {
  const source = pdf.toString("latin1");
  const runs: PdfTextRun[] = [];
  let page = 0;
  for (const match of source.matchAll(/stream\r?\n/g)) {
    const start = (match.index ?? 0) + match[0].length;
    let content: string;
    try {
      content = inflateSync(pdf.subarray(start, source.indexOf("endstream", start))).toString(
        "latin1",
      );
    } catch {
      continue;
    }
    if (!content.includes(" TJ")) continue;
    page += 1;

    let ctm: Matrix = IDENTITY;
    let textMatrix: Matrix = IDENTITY;
    const stack: Matrix[] = [];
    const operands: string[] = [];
    // Tokens: hex/TJ arrays, numbers and operators.
    for (const [token] of content.matchAll(/\[[^\]]*\]|<[^>]*>|\/?[^\s[\]<>/]+/g)) {
      if (token.startsWith("[") || /^-?[\d.]+$/.test(token) || token.startsWith("/")) {
        operands.push(token);
        continue;
      }
      switch (token) {
        case "q":
          stack.push(ctm);
          break;
        case "Q":
          ctm = stack.pop() ?? IDENTITY;
          break;
        case "cm":
          ctm = multiply(toMatrix(operands), ctm);
          break;
        case "BT":
          textMatrix = IDENTITY;
          break;
        case "Tm":
          textMatrix = toMatrix(operands);
          break;
        case "TJ": {
          const [, , , , x, y] = multiply(textMatrix, ctm);
          runs.push({ page, text: decodeTj(operands.at(-1) ?? ""), x, y: pageHeight - y });
          break;
        }
        default:
          break;
      }
      operands.length = 0;
    }
  }
  return runs;
}

import { describe, expect, it } from "vitest";
import { docSignatureSteps, sanitizeDocContent, type DocNode } from "@/lib/esignDoc";

const sig = (stepId: string): DocNode => ({ type: "signatureBlock", attrs: { stepId, showName: true, showRole: true, stamp: false, size: "m", align: "center" } });
const cell = (...content: DocNode[]): DocNode => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null }, content });
const table = (...cells: DocNode[]): DocNode => ({ type: "table", content: [{ type: "tableRow", content: cells }] });
const p = (text: string): DocNode => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("saving a document keeps every signature box the editor shows", () => {
  it("a signature row inside a list item", () => {
    const doc: DocNode = {
      type: "doc",
      content: [{ type: "orderedList", content: [{ type: "listItem", content: [p("بند"), table(cell(sig("doctor")), cell(sig("hr")))] }] }],
    };
    expect(docSignatureSteps(sanitizeDocContent(doc)!)).toEqual(["doctor", "hr"]);
  });

  it("a table inside a table cell", () => {
    const doc: DocNode = { type: "doc", content: [table(cell(table(cell(p("الطبيب")), cell(sig("doctor")))), cell(sig("hr")))] };
    expect(docSignatureSteps(sanitizeDocContent(doc)!)).toEqual(["doctor", "hr"]);
  });

  it("a list item still starts with a paragraph", () => {
    const doc: DocNode = { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [sig("doctor")] }] }] };
    const item = sanitizeDocContent(doc)!.content![0].content![0];
    expect(item.content!.map((n) => n.type)).toEqual(["paragraph", "signatureBlock"]);
  });
});

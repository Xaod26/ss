// Run: node test.mjs — loads the ledger script with a fake DOM and checks the money and SKU rules.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const code = html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));

// Every DOM lookup returns an object that accepts any call or property.
const stub = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.iterator ? [][Symbol.iterator] : k === "value" ? "" : stub()), set: () => true, apply: () => stub() });
const document = { querySelector: stub, querySelectorAll: () => [], createElement: stub, body: stub() };
const ctx = vm.createContext({ document, window: { addEventListener() {} }, location: { hash: "" }, requestAnimationFrame: () => 1, setTimeout, clearTimeout, structuredClone, Intl, console });
vm.runInContext(code, ctx);
const run = src => vm.runInContext(src, ctx);

// 1. A lot's price is spread across its cards and adds back up to what was paid (within rounding).
run(`IMP.headers = ["Product Name", "Quantity", "Market Price"];
  IMP.rows = [["A", "1", "50"], ["B", "2", "10"], ["C", "3", "0.33"]];
  IMP.map = guessMap(IMP.headers); IMP.lotName = "Test"; IMP.paid = { __one: "100" }; IMP.alloc = "market"`);
const lot = run("importPlan().lots[0]");
const spread = lot.items.reduce((s, i) => s + i.cost * i.qty, 0);
assert.ok(Math.abs(spread - 100) <= 0.05, `costs add up to ${spread}, expected 100`);
assert.equal(lot.items.map(i => i.sku).join(), "L001-001,L001-002,L001-003");

// 2. A lot code still used by old sales is never handed out again.
run(`S.sales.set("s1", { id: "s1", sku: "L004-001" })`);
assert.equal(run("nextLotNumber()"), 5);

// 3. "Price paid" is not guessed as the market price.
assert.equal(run(`guessMap(["Name", "Price Paid"]).market`), undefined);

// 4. CSV export neutralizes formulas but keeps negative numbers as numbers.
assert.equal(run(`csvCell("=HYPERLINK(1)")`), "'=HYPERLINK(1)");
assert.equal(run(`csvCell("-3.20")`), "-3.20");

console.log("ok");

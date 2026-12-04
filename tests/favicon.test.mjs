import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("favicon.ico is a small local ICO of PNG frames and the page links it", () => {
  const ico = readFileSync(new URL("favicon.ico", root));
  assert.ok(ico.length < 4096, `favicon is ${ico.length} bytes`);
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  const count = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i += 1) {
    const at = 6 + i * 16;
    sizes.push(ico[at] || 256);
    const length = ico.readUInt32LE(at + 8);
    const offset = ico.readUInt32LE(at + 12);
    assert.ok(offset + length <= ico.length);
    assert.equal(ico.subarray(offset, offset + 8).toString("hex"), "89504e470d0a1a0a");
  }
  assert.deepEqual(sizes, [16, 32, 48]);
  const html = readFileSync(new URL("index.html", root), "utf8");
  assert.match(html, /<link rel="icon" href="favicon\.ico"/);
  assert.doesNotMatch(html, /<link rel="icon" href="https?:/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { createZipBlob } from "../src/services/zip.js";

test("createZipBlob writes a valid stored entry and central directory", async () => {
  const name = "sprite.png";
  const payload = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const blob = createZipBlob([{ name, data: payload }]);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);

  assert.equal(blob.type, "application/zip");
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const nameLength = view.getUint16(26, true);
  assert.equal(new TextDecoder().decode(bytes.slice(30, 30 + nameLength)), name);
  assert.deepEqual(
    Array.from(bytes.slice(30 + nameLength, 30 + nameLength + payload.length)),
    Array.from(payload),
  );

  const centralOffset = 30 + nameLength + payload.length;
  assert.equal(view.getUint32(centralOffset, true), 0x02014b50);
  assert.equal(view.getUint32(bytes.length - 22, true), 0x06054b50);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { GaiaClient, GaiaError } from "../scripts/gaia-client.js";

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });

test("urls", async () => {
  const calls = [];
  const c = new GaiaClient("https://gaia.example/", { fetchImpl: async (u, i) => { calls.push([u, i]); return reply(200, {}); } });
  await c.inspect("toril", "obj 1", { perspective: "Elf", context: "night" });
  assert.equal(calls[0][0], "https://gaia.example/toril/inspect?obj=obj+1&perspective=Elf&context=night");
  await c.influenceInspector("toril", { target: "x", channels: ["social"] });
  assert.equal(calls[1][1].method, "POST");
  assert.deepEqual(JSON.parse(calls[1][1].body), { target: "x", radius_m: 250, channels: ["social"] });
});

test("errors are classified", async () => {
  const cases = [[() => reply(502, {}), "down"], [() => reply(404, {}), "not_found"], [() => reply(500, {}), "server"], [() => { throw new TypeError("Failed to fetch"); }, "down"]];
  for (const [h, code] of cases) {
    const c = new GaiaClient("https://gaia.example", { fetchImpl: async () => h() });
    await assert.rejects(c.worldSettings("w"), (e) => e instanceof GaiaError && e.code === code);
  }
  const slow = new GaiaClient("https://g", { timeoutMs: 20, fetchImpl: (u, { signal }) => new Promise((_, rej) => signal.addEventListener("abort", () => rej(new Error("abort")))) });
  await assert.rejects(slow.worldSettings("w"), (e) => e.code === "timeout");
});

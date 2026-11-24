"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const folder = process.argv[2] || path.join(__dirname,
  "../basilisk/internaluserscripts/bundled-scripts");

function install(fallback) {
  class R extends ReadableStream {
    getReader() { const r = super.getReader(); r.closed.catch(() => {}); return r; }
  }
  class W extends WritableStream {
    getWriter() { const w = super.getWriter(); w.closed.catch(() => {}); return w; }
  }
  Object.defineProperty(R.prototype, "pipeThrough", {value: undefined, configurable: true});
  Object.defineProperty(R.prototype, "pipeTo", {value: undefined, configurable: true});
  const window = {ReadableStream: R, WritableStream: W, Promise};
  for (const name of fallback ? ["pipethrough"] : ["pipeto", "pipethrough"]) {
    const file = path.join(folder, "readablestream-" + name + "-polyfill.user.js");
    vm.runInNewContext(fs.readFileSync(file, "utf8"), {window}, {filename: file});
  }
  return {R, W};
}

function throwsExactly(call, reason) {
  let threw = false;
  try { call(); } catch (error) { threw = true; assert.ok(Object.is(error, reason)); }
  assert.equal(threw, true);
}

(async function () {
  let cases = 0;
  for (const mode of ["pipeTo", "pipeThrough", "fallback"]) {
    const {R, W} = install(mode === "fallback");
    const call = (source, sink, options) => mode === "pipeTo"
      ? source.pipeTo(sink, options)
      : source.pipeThrough({readable: new R(), writable: sink}, options);

    // Failure to acquire a writer must release only our new reader.
    const source = new R(), sink = new W(), held = sink.getWriter();
    assert.throws(() => call(source, sink), {name: "TypeError"});
    assert.equal(source.locked, false);
    assert.equal(sink.locked, true);
    held.releaseLock(); ++cases;

    const heldSource = new R(), emptySink = new W(), reader = heldSource.getReader();
    assert.throws(() => call(heldSource, emptySink), {name: "TypeError"});
    assert.equal(heldSource.locked, true);
    assert.equal(emptySink.locked, false);
    reader.releaseLock(); ++cases;

    for (const reason of [undefined, false, 0, NaN, {}]) {
      const input = new R();
      class FailingWriter extends W { getWriter() { throw reason; } }
      const output = new FailingWriter();
      throwsExactly(() => call(input, output), reason);
      assert.equal(input.locked, false);
      assert.equal(output.locked, false); ++cases;
    }

    for (const key of ["preventClose", "preventAbort", "preventCancel", "signal"]) {
      for (const reason of [undefined, false, 0, NaN, {}]) {
        const input = new R(), output = new W();
        const options = Object.defineProperty({}, key, {get() { throw reason; }});
        throwsExactly(() => call(input, output, options), reason);
        assert.equal(input.locked, false);
        assert.equal(output.locked, false); ++cases;
      }
    }

    const chunks = [];
    const input = new R({start(c) { c.enqueue(3); c.enqueue(7); c.close(); }});
    const output = new W({write(chunk) { chunks.push(chunk); }});
    await call(input, output);
    await new Promise(setImmediate);
    await new Promise(setImmediate);
    assert.deepEqual(chunks, [3, 7]);
    assert.equal(input.locked, false);
    assert.equal(output.locked, false); ++cases;
  }
  console.log("PASS stream acquisition cleanup: " + cases + " cases across pipeTo/pipeThrough/fallback");
})().catch(error => { console.error(error); process.exitCode = 1; });

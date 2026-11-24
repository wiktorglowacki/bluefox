"use strict";

// Focused outcome check using real Node Streams; not full Streams conformance.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const file = process.argv[2] || path.join(__dirname,
  "../basilisk/internaluserscripts/bundled-scripts/readablestream-pipeto-polyfill.user.js");

// Observe the native closed promises so unrelated best-effort cleanup behavior
// cannot hide the returned pipeTo outcome under test. The native algorithms and
// stream state still come from Node. No global prototype is modified.
class TestReadable extends ReadableStream {
  getReader() {
    const reader = super.getReader();
    reader.closed.catch(() => {});
    return reader;
  }
}
class TestWritable extends WritableStream {
  getWriter() {
    const writer = super.getWriter();
    writer.closed.catch(() => {});
    return writer;
  }
}
Object.defineProperty(TestReadable.prototype, "pipeTo", {value: undefined, configurable: true});
const window = {ReadableStream: TestReadable, WritableStream: TestWritable, Promise};
vm.runInNewContext(fs.readFileSync(file, "utf8"), {window}, {filename: file});
assert.equal(window.__internalUserscriptsReadableStreamPipeToPolyfill, true);

async function check(pipeTo) {
  let cases = 0;
  const reasons = [undefined, null, false, 0, -0, "", NaN, new Error("sentinel")];
  for (const stage of ["read", "write", "close"]) {
    for (const reason of reasons) {
      const source = new TestReadable({start(controller) {
        if (stage === "read") controller.error(reason);
        else {
          if (stage === "write") controller.enqueue(7);
          controller.close();
        }
      }});
      const sink = new TestWritable({
        write() { if (stage === "write") return Promise.reject(reason); },
        close() { if (stage === "close") return Promise.reject(reason); }
      });
      // Cancel/abort promises have a separate known cleanup issue. Keep this
      // regression on rejection status and exact reason, independent of cleanup.
      let rejected = false;
      try {
        await pipeTo.call(source, sink, {preventCancel: true, preventAbort: true});
      } catch (error) {
        rejected = true;
        assert.ok(Object.is(error, reason), stage + ": rejection reason changed");
      }
      assert.equal(rejected, true, stage + ": rejection became fulfillment");
      assert.equal(source.locked, false);
      assert.equal(sink.locked, false);
      ++cases;
    }
  }
  for (const preventClose of [false, true]) {
    const chunks = [];
    let closed = 0;
    const source = new TestReadable({start(controller) {
      controller.enqueue(1); controller.enqueue(2); controller.close();
    }});
    const sink = new TestWritable({write(chunk) { chunks.push(chunk); }, close() { ++closed; }});
    assert.equal(await pipeTo.call(source, sink, {preventClose}), undefined);
    assert.deepEqual(chunks, [1, 2]);
    assert.equal(closed, preventClose ? 0 : 1);
    assert.equal(source.locked, false);
    assert.equal(sink.locked, false);
    ++cases;
  }
  return cases;
}

const ticks = async () => { await new Promise(setImmediate); await new Promise(setImmediate); };
async function checkShutdown(pipeTo) {
  for (const direction of ["read", "write"]) for (const fails of [false, true]) {
    let resolve, reject, cancels = 0, aborts = 0, status = "pending", received;
    const shutdown = new Promise((ok, bad) => { resolve = ok; reject = bad; });
    const original = direction + "-error", cleanupReason = direction === "read" ? undefined : false;
    const source = new TestReadable({start(c) { if (direction === "read") c.error(original); else c.enqueue(7); },
      cancel(reason) { ++cancels; assert.equal(reason, original); return shutdown; }});
    const sink = new TestWritable({write() { return Promise.reject(original); },
      abort(reason) { ++aborts; assert.equal(reason, original); return shutdown; }});
    const operation = pipeTo.call(source, sink).then(() => { status = "fulfilled"; },
      reason => { status = "rejected"; received = reason; });
    await ticks();
    assert.equal(status, "pending", "pipe settled before shutdown finished");
    assert.equal(source.locked, true); assert.equal(sink.locked, true);
    assert.equal(cancels, direction === "read" ? 0 : 1);
    assert.equal(aborts, direction === "read" ? 1 : 0);
    if (fails) reject(cleanupReason); else resolve();
    await operation;
    assert.equal(status, "rejected");
    assert.ok(Object.is(received, fails ? cleanupReason : original));
    assert.equal(source.locked, false); assert.equal(sink.locked, false);
  }
}
async function checkAbort(pipeTo) {
  for (const active of [false, true]) {
    const controller = new AbortController();
    let cancels = 0, aborts = 0, status = "pending", received;
    const source = new TestReadable({cancel() { ++cancels; }});
    const sink = new TestWritable({abort() { ++aborts; }});
    if (!active) controller.abort(false);
    const operation = pipeTo.call(source, sink, {signal: controller.signal})
      .then(() => { status = "fulfilled"; }, reason => { status = "rejected"; received = reason; });
    if (active) {
      await ticks(); assert.equal(status, "pending");
      assert.equal(source.locked, true); assert.equal(sink.locked, true);
      controller.abort(false);
    }
    await operation;
    assert.equal(status, "rejected"); assert.ok(Object.is(received, controller.signal.reason));
    assert.equal(source.locked, false); assert.equal(sink.locked, false);
    assert.equal(cancels, 1); assert.equal(aborts, 1);
  }
}

(async function () {
  const nativeCases = await check(ReadableStream.prototype.pipeTo);
  const polyfillCases = await check(TestReadable.prototype.pipeTo);
  await checkShutdown(ReadableStream.prototype.pipeTo);
  await checkShutdown(TestReadable.prototype.pipeTo);
  await checkAbort(ReadableStream.prototype.pipeTo);
  await checkAbort(TestReadable.prototype.pipeTo);
  console.log("PASS pipeTo outcomes: native=" + nativeCases + " polyfill=" + polyfillCases + "; shutdown=4+4 abort-smoke=2+2");
})().catch(error => { console.error(error); process.exitCode = 1; });

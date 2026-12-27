import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const tempDir = await mkdtemp(join(tmpdir(), "stats-snapshot-cache-"));
after(() => rm(tempDir, { recursive: true, force: true }));
const bundlePath = join(tempDir, "statsSnapshotCache.mjs");
await build({
  entryPoints: [
    fileURLToPath(new URL("../src/data/local/statsSnapshotCache.ts", import.meta.url)),
  ],
  outfile: bundlePath,
  bundle: true,
  platform: "node",
  format: "esm",
});
const { createStatsSnapshotCache } = await import(pathToFileURL(bundlePath).href);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("reuses the uid snapshot and its fetched timestamp without another load", async () => {
  const cache = createStatsSnapshotCache();
  let calls = 0;
  const loader = async (uid) => {
    calls += 1;
    return [{ uid, hours: 2 }];
  };
  const before = Date.now();
  const first = await cache.load("alice", loader);
  const second = await cache.load("alice", loader);

  assert.equal(calls, 1);
  assert.strictEqual(second, first);
  assert.strictEqual(cache.getSnapshot("alice"), first);
  assert.ok(first.loadedAt >= before && first.loadedAt <= Date.now());
});

test("deduplicates concurrent mount/StrictMode requests", async () => {
  const cache = createStatsSnapshotCache();
  const pending = deferred();
  let calls = 0;
  const loader = () => {
    calls += 1;
    return pending.promise;
  };
  const first = cache.load("alice", loader);
  const replay = cache.load("alice", loader);
  assert.strictEqual(replay, first);
  await Promise.resolve();
  assert.equal(calls, 1);
  pending.resolve(["alice snapshot"]);
  const [a, b] = await Promise.all([first, replay]);
  assert.strictEqual(a, b);
});

test("isolates pending requests and snapshots by uid", async () => {
  const cache = createStatsSnapshotCache();
  const alice = deferred();
  const bob = deferred();
  const loader = (uid) => uid === "alice" ? alice.promise : bob.promise;
  const a = cache.load("alice", loader);
  const b = cache.load("bob", loader);
  assert.notStrictEqual(a, b);
  bob.resolve(["bob"]);
  const bobSnapshot = await b;
  assert.equal(cache.getSnapshot("alice"), null);
  alice.resolve(["alice"]);
  const aliceSnapshot = await a;
  assert.deepEqual(aliceSnapshot.data, ["alice"]);
  assert.deepEqual(bobSnapshot.data, ["bob"]);
  assert.strictEqual(cache.getSnapshot("bob"), bobSnapshot);
  assert.strictEqual(cache.getSnapshot("alice"), aliceSnapshot);
});

test("forced refresh refetches while retaining the last snapshot until success", async () => {
  const cache = createStatsSnapshotCache();
  const initial = await cache.load("alice", async () => ["old"]);
  const pending = deferred();
  let refreshCalls = 0;
  const loader = () => {
    refreshCalls += 1;
    return pending.promise;
  };
  const refresh = cache.load("alice", loader, true);
  assert.strictEqual(cache.getSnapshot("alice"), initial);
  assert.strictEqual(cache.load("alice", loader, true), refresh);
  assert.strictEqual(cache.load("alice", loader), refresh);
  await Promise.resolve();
  assert.equal(refreshCalls, 1);
  pending.resolve(["new"]);
  const updated = await refresh;
  assert.notStrictEqual(updated, initial);
  assert.deepEqual(updated.data, ["new"]);
  assert.strictEqual(cache.getSnapshot("alice"), updated);
  assert.strictEqual(await cache.load("alice", loader), updated);
  assert.equal(refreshCalls, 1);
});

test("a failed initial request can be retried", async () => {
  const cache = createStatsSnapshotCache();
  const failure = new Error("offline");
  await assert.rejects(cache.load("alice", async () => { throw failure; }), failure);
  assert.equal(cache.getSnapshot("alice"), null);
  const recovered = await cache.load("alice", async () => ["recovered"]);
  assert.deepEqual(recovered.data, ["recovered"]);
});

test("a synchronously throwing loader also permits retry", async () => {
  const cache = createStatsSnapshotCache();
  await assert.rejects(
    cache.load("alice", () => { throw new Error("sync failure"); }),
    /sync failure/
  );
  assert.deepEqual((await cache.load("alice", async () => [])).data, []);
});

test("failed refresh retains the same uid snapshot and timestamp", async () => {
  const cache = createStatsSnapshotCache();
  const initial = await cache.load("alice", async () => ["last good"]);
  await assert.rejects(
    cache.load("alice", async () => { throw new Error("refresh failed"); }, true),
    /refresh failed/
  );
  assert.strictEqual(cache.getSnapshot("alice"), initial);
  assert.strictEqual(
    await cache.load("alice", async () => assert.fail("must use retained cache")),
    initial
  );
  assert.equal(cache.getSnapshot("bob"), null);
  const retried = await cache.load("alice", async () => ["fresh"], true);
  assert.deepEqual(retried.data, ["fresh"]);
});

test("clear invalidates pending responses so they cannot repopulate the cache", async () => {
  const cache = createStatsSnapshotCache();
  const pending = deferred();
  const request = cache.load("alice", () => pending.promise);
  await Promise.resolve();
  cache.clear();
  pending.resolve(["stale"]);
  assert.equal(await request, null);
  assert.equal(cache.getSnapshot("alice"), null);
});

test("stale completion cannot replace or deduplicate a new same-uid session", async () => {
  const cache = createStatsSnapshotCache();
  const oldPending = deferred();
  const newPending = deferred();
  const oldRequest = cache.load("alice", () => oldPending.promise);
  await Promise.resolve();
  cache.clear();
  const newRequest = cache.load("alice", () => newPending.promise);
  assert.notStrictEqual(newRequest, oldRequest);
  oldPending.resolve(["previous session"]);
  assert.equal(await oldRequest, null);
  assert.strictEqual(
    cache.load("alice", async () => assert.fail("new request is still in flight")),
    newRequest
  );
  newPending.resolve(["current session"]);
  const current = await newRequest;
  assert.deepEqual(current.data, ["current session"]);
  assert.strictEqual(cache.getSnapshot("alice"), current);
});

test("stale failures are ignored and cannot affect a new session", async () => {
  const cache = createStatsSnapshotCache();
  const pending = deferred();
  const oldRequest = cache.load("alice", () => pending.promise);
  await Promise.resolve();
  cache.clear();
  const current = await cache.load("alice", async () => ["current"]);
  pending.reject(new Error("previous session failure"));
  assert.equal(await oldRequest, null);
  assert.strictEqual(cache.getSnapshot("alice"), current);
});

test("clear removes all users and notifies mounted consumers until unsubscribed", async () => {
  const cache = createStatsSnapshotCache();
  await cache.load("alice", async () => ["alice"]);
  await cache.load("bob", async () => ["bob"]);
  let notifications = 0;
  const unsubscribe = cache.subscribeToClear(() => { notifications += 1; });
  cache.clear();
  assert.equal(cache.getSnapshot("alice"), null);
  assert.equal(cache.getSnapshot("bob"), null);
  assert.equal(notifications, 1);
  unsubscribe();
  cache.clear();
  assert.equal(notifications, 1);
});

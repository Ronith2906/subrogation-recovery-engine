import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_AS_OF } from "../lib/format.ts";
import { actorFromToken, DEMO_EXAMINER_TOKEN, DEMO_REVIEWER_TOKEN } from "./auth.ts";
import {
  BROWSER_LOG_LIMIT,
  BrowserLogRefusal,
  browserLayer,
  browserLogEnabled,
  loadBrowserLog,
} from "./browser.ts";

const examiner = actorFromToken(DEMO_EXAMINER_TOKEN);
const reviewer = actorFromToken(DEMO_REVIEWER_TOKEN);

function withEnv(values: Record<string, string | undefined>, fn: () => void) {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(values)) {
    saved[key] = process.env[key];
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
  try {
    fn();
  } finally {
    for (const key of Object.keys(saved)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

test("each request can run on a fresh instance when the browser carries the log", async () => {
  // Request 1: build the case with no saved log.
  const first = browserLayer(undefined);
  const decided = await first.layer.decide({
    claimId: "CLM-20115",
    actor: examiner,
    asOf: DEMO_AS_OF,
  });
  assert.equal(decided.trust.latest?.signOffStatus, "pending");
  const afterDecide = first.store.snapshot();
  assert.equal(afterDecide.length, 2);

  // Request 2, another server instance: reload the claim from the browser's log.
  const second = browserLayer(JSON.parse(JSON.stringify(afterDecide)));
  const reloaded = await second.layer.getClaimTrust("CLM-20115", DEMO_AS_OF);
  assert.equal(reloaded.latest?.decisionHash, decided.trust.latest?.decisionHash);
  assert.equal(reloaded.chain.valid, true);

  // Request 3, another instance again: the reviewer approves.
  const third = browserLayer(JSON.parse(JSON.stringify(second.store.snapshot())));
  const signed = await third.layer.signOff({
    claimId: "CLM-20115",
    actor: reviewer,
    action: "approve",
    decisionHash: String(decided.trust.latest?.decisionHash),
    rationale: "Checked the record.",
  });
  assert.equal(signed.trust.latest?.signOffStatus, "approved");
  assert.equal(signed.trust.latest?.final, true);
  assert.equal(signed.trust.chain.valid, true);
  assert.equal(third.store.snapshot().length, 3);
});

test("a changed log is refused and asks the browser to start again", async () => {
  const first = browserLayer(undefined);
  await first.layer.decide({ claimId: "CLM-20115", actor: examiner, asOf: DEMO_AS_OF });
  const records = first.store.snapshot();
  records[1] = { ...records[1], payload: { ...records[1].payload, decision: "release-now" } };
  assert.throws(
    () => loadBrowserLog(records),
    (error: unknown) => error instanceof BrowserLogRefusal && error.resetLog === true,
  );
});

test("a log that is not a list of records, or too long, is refused", () => {
  assert.throws(() => loadBrowserLog("nope"), BrowserLogRefusal);
  assert.throws(() => loadBrowserLog([{ seq: 0 }]), BrowserLogRefusal);
  assert.throws(
    () => loadBrowserLog(new Array(BROWSER_LOG_LIMIT + 1).fill({})),
    BrowserLogRefusal,
  );
  assert.deepEqual(loadBrowserLog(undefined), []);
  assert.deepEqual(loadBrowserLog([]), []);
});

test("browser mode is on for Vercel without the engine, and can be set either way", () => {
  const off = {
    COMPLIANCE_ENGINE_URL: undefined,
    COMPLIANCE_ENGINE_TOKEN: undefined,
    RECOVERY_DESK_TRUST_STORE: undefined,
    VERCEL: undefined,
  };
  withEnv(off, () => assert.equal(browserLogEnabled(), false));
  withEnv({ ...off, VERCEL: "1" }, () => assert.equal(browserLogEnabled(), true));
  withEnv({ ...off, VERCEL: "1", RECOVERY_DESK_TRUST_STORE: "file" }, () =>
    assert.equal(browserLogEnabled(), false),
  );
  withEnv({ ...off, RECOVERY_DESK_TRUST_STORE: "browser" }, () =>
    assert.equal(browserLogEnabled(), true),
  );
  withEnv(
    {
      ...off,
      VERCEL: "1",
      COMPLIANCE_ENGINE_URL: "http://127.0.0.1:8000",
      COMPLIANCE_ENGINE_TOKEN: "test-token",
    },
    () => assert.equal(browserLogEnabled(), false),
  );
});

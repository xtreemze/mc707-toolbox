// A clip's motion lanes (zen/zc-motion.js, layout from Ada Locriana's mctools_sidechain) and the Motion test:
// read which lanes hold motion, write the test shape into one lane, read it back.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, closeBrowser } from './helpers.mjs';

after(closeBrowser);

test('Motion: lanes are 8 values a step, at the clip + 04 00 00 + step and lane, none as FF', async () => {
  const { page, errors } = await openApp();
  const r = await page.evaluate(() => {
    const M = window.__app.motion;
    return {
      a: M.motionAddr(0, 0, 0, 3),
      b: M.motionAddr(0, 0, 2, 0) - M.motionAddr(0, 0, 0, 0),
      enc: M.encodeMotion([0, 127, -1, 64, 5, -1, -1, 100]),
      dec: M.decodeMotion(M.encodeMotion([0, 127, -1, 64, 5, -1, -1, 100])),
      thin: M.motionThin([5, 5, 6, 6, 6, 7]),
      shape: M.testShape(4)
    };
  });
  /* 20 04 00 30 packed is 0x4010030 linear */
  assert.equal(r.a, (0x20 << 21) | (0x04 << 14) | (0x00 << 7) | 0x30);
  assert.equal(r.b, 2 << 7, 'steps are 01 00 apart');
  assert.deepEqual(r.enc, [0, 0, 7, 15, 15, 15, 4, 0, 0, 5, 15, 15, 15, 15, 6, 4]);
  assert.deepEqual(r.dec, [0, 127, -1, 64, 5, -1, -1, 100]);
  assert.deepEqual(r.thin, [5, -1, 6, -1, -1, 7]);
  assert.equal(r.shape.length, 32);
  assert.equal(r.shape[0], 0);
  assert.equal(Math.max(...r.shape), 127);
  assert.deepEqual(errors, []);
});

test('Motion test: reads which lanes hold motion, writes the test shape to SOUND (C4) and reads it back', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  /* a 4-step clip on track 4, clip 2: no motion but some on MOD */
  await page.evaluate(() => {
    const Q = window.__app.seq,
      M = window.__app.motion,
      mem = window.__zcMem,
      put = (l, b) => b.forEach((x, i) => mem.set(l + i, x));
    put(Q.paramAddr(3, 1), [1, 0, 4]);
    for (let s = 0; s < 4; s++)
      for (let l = 0; l < 8; l++)
        put(M.motionAddr(3, 1, s, l), M.encodeMotion(l === 1 && s === 2 ? [90, -1, -1, -1, 40, -1, -1, -1] : []));
    M.motionTestOpen();
  });
  await page.selectOption('#mtOv select[aria-label=Track]', '3');
  await page.selectOption('#mtOv select[aria-label=Clip]', '1');
  await page.click('#mtOv button:has-text("Read every lane")');
  await page.waitForFunction(() => /Lane 8: /.test(document.querySelector('#mtOv .sfOut').textContent), null, {
    timeout: 30000
  });
  const read = await page.textContent('#mtOv .sfOut');
  assert.match(read, /FILTER: no motion/);
  assert.match(read, /MOD: 2 values, 40 to 90 \(first at step 3: 90\)/);
  assert.match(read, /SOUND \(C4\): no motion/);
  await page.click('#mtOv button:has-text("Write test shape")');
  await page.getByRole('button', { name: 'Write', exact: true }).click();
  await page.waitForFunction(
    () => /Wrote the test shape/.test(document.querySelector('#mtOv .sfOut').textContent),
    null,
    { timeout: 30000 }
  );
  assert.match(await page.textContent('#mtOv .sfOut'), /SOUND \(C4\) of track 4 clip 2: read back the same/);
  const got = await page.evaluate(() => {
    const M = window.__app.motion,
      mem = window.__zcMem;
    return M.decodeMotion(Array.from({ length: 16 }, (_, i) => mem.get(M.motionAddr(3, 1, 0, 3) + i)));
  });
  assert.equal(got[0], 0, 'starts at 0');
  /* what was heard goes into the results */
  await page.selectOption('#mtOv select[aria-label="What did you hear?"]', { index: 1 });
  await page.fill('#mtOv input[type=text]', 'LEVEL');
  await page.click('#mtOv button:has-text("Add to results")');
  assert.match(
    await page.textContent('#mtOv .sfOut'),
    /Heard on SOUND \(C4\) \(track 4 clip 2\): Volume: fades in and out; LEVEL/
  );
  /* MOD is left alone */
  const c2 = await page.evaluate(() => {
    const M = window.__app.motion,
      mem = window.__zcMem;
    return M.decodeMotion(Array.from({ length: 16 }, (_, i) => mem.get(M.motionAddr(3, 1, 2, 1) + i)));
  });
  assert.deepEqual(c2, [90, -1, -1, -1, 40, -1, -1, -1]);
  assert.deepEqual(errors, []);
});

test('Motion audit fails closed on a missing later step, partial reply and wrong address', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.evaluate(() => {
    const M = window.__app.motion,
      Q = window.__app.seq,
      mem = window.__zcMem;
    const put = (address, bytes) => bytes.forEach((v, i) => mem.set(address + i, v));
    put(Q.paramAddr(0, 0), [1, 0, 2]);
    for (let step = 0; step < 2; step++)
      for (let lane = 0; lane < 8; lane++) put(M.motionAddr(0, 0, step, lane), M.encodeMotion([]));
    M.motionTestOpen();
  });
  await page.selectOption('#mtOv select[aria-label=Track]', '0');
  await page.click('#mtOv button:has-text("Read every lane")');
  await page.waitForFunction(() => /Lane 8: /.test(document.querySelector('#mtOv .sfOut').textContent));
  const result = await page.evaluate(async () => {
    const M = window.__app.motion,
      mem = window.__zcMem;
    window.__out.length = 0;
    const put = (address, bytes) => bytes.forEach((v, i) => mem.set(address + i, v));
    const first = M.motionAddr(0, 0, 0, 0),
      second = M.motionAddr(0, 0, 1, 0);
    put(first, M.encodeMotion([]));
    for (let i = 0; i < 16; i++) mem.delete(second + i);
    const missing = await M.readMotion(0, 0, 0, 2);
    put(second, [15, 15, 15, 15]);
    const partial = await M.readMotion(0, 0, 0, 2);
    put(second, M.encodeMotion([]));
    window.__zcOdd = true;
    const wrong = await M.readMotion(0, 0, 0, 2);
    window.__zcOdd = false;
    put(second, [16, 15, ...M.encodeMotion([]).slice(2)]);
    const malformed = await M.readMotion(0, 0, 0, 2);
    put(second, M.encodeMotion([]));
    window.__zcBadChecksum = true;
    const corrupt = await M.readMotion(0, 0, 0, 2);
    window.__zcBadChecksum = false;
    const valid = await M.readMotion(0, 0, 0, 2);
    return {
      missing,
      partial,
      wrong,
      malformed,
      corrupt,
      valid,
      writes: window.__out.filter(b => b[0] === 0xf0 && b[7] === 0x12).length
    };
  });
  assert.equal(result.missing, null);
  assert.equal(result.partial, null);
  assert.equal(result.wrong, null);
  assert.equal(result.malformed, null);
  assert.equal(result.corrupt, null);
  assert.deepEqual(result.valid, Array(16).fill(-1));
  assert.equal(result.writes, 0);
  assert.deepEqual(errors, []);
});

test('XYZ audit reads every active step, distinguishes motion, empty and unknown, and never writes', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.evaluate(() => {
    const M = window.__app.motion,
      Q = window.__app.seq,
      mem = window.__zcMem;
    const put = (address, bytes) => bytes.forEach((v, i) => mem.set(address + i, v));
    put(Q.paramAddr(0, 0), [1, 2, 2]); // 34 active steps, past the 32-step diagnostic preview
    for (let step = 0; step < 34; step++)
      for (let lane = 0; lane < 3; lane++)
        put(M.motionAddr(0, 0, step, lane), M.encodeMotion(step === 33 && lane === 2 ? [30] : []));
    M.motionTestOpen();
    window.__out.length = 0;
  });
  await page.selectOption('#mtOv select[aria-label=Track]', '0');
  await page.click('#mtOv button:has-text("Audit XYZ motion")');
  await page.waitForFunction(() =>
    /34 active steps; recorded values FILTER\/MOD\/FX: 0\/0\/1/.test(document.querySelector('#mtOv .sfOut').textContent)
  );
  const result = await page.evaluate(async () => {
    const M = window.__app.motion,
      Q = window.__app.seq,
      mem = window.__zcMem;
    const put = (a, b) => b.forEach((v, i) => mem.set(a + i, v));
    put(M.motionAddr(0, 0, 33, 2), M.encodeMotion([]));
    const empty = await M.auditSpatialKnobs(0, 0);
    const a = M.motionAddr(0, 0, 33, 2);
    mem.delete(a + 15);
    const unknown = await M.auditSpatialKnobs(0, 0);
    put(a, M.encodeMotion([]));
    const changed = await M.auditSpatialKnobs(0, 0, done => {
      if (done === 34) put(Q.paramAddr(0, 0), [1, 2, 1]);
    });
    return { empty, unknown, changed, writes: window.__out.filter(b => b[0] === 0xf0 && b[7] === 0x12).length };
  });
  assert.deepEqual(result.empty, { status: 'empty-active-steps', steps: 34, counts: [0, 0, 0] });
  assert.deepEqual(result.unknown, { status: 'unknown', steps: 34, counts: null });
  assert.deepEqual(result.changed, { status: 'unknown', steps: 34, counts: null });
  assert.equal(result.writes, 0);
  assert.deepEqual(errors, []);
});

test('scene-range audit deduplicates clips, rejects changed live scene mappings, and cancels without writes', async () => {
  const { page, errors } = await openApp();
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.evaluate(() => {
    const M = window.__app.motion,
      Q = window.__app.seq,
      mem = window.__zcMem;
    const put = (address, bytes) => bytes.forEach((v, i) => mem.set(address + i, v));
    const project = 0x10 << 21;
    const sceneAddress = t => project + (8 << 7) + t * (2 << 7) + 0x3e;
    put(
      project,
      Array.from('AUDIT FIXTURE'.padEnd(16, ' '), c => c.charCodeAt(0))
    );
    for (let t = 0; t < 8; t++) put(sceneAddress(t), t === 0 ? [1, 1] : t === 1 ? [0, 2] : [0, 0]);
    for (const [t, k] of [
      [0, 0],
      [1, 1]
    ]) {
      put(Q.paramAddr(t, k), [1, 0, 2]);
      for (let s = 0; s < 2; s++)
        for (let l = 0; l < 3; l++)
          put(M.motionAddr(t, k, s, l), M.encodeMotion(t === 1 && s === 1 && l === 0 ? [17] : []));
    }
    window.__out.length = 0;
    M.motionTestOpen();
  });
  await page.locator('#mtOv input[aria-label="Scene count"]').fill('2');
  await page.click('#mtOv button:has-text("Audit scene range")');
  await page.waitForFunction(() => /2 unique clips, motion/.test(document.querySelector('#mtOv .sfOut').textContent));
  const result = await page.evaluate(async () => {
    const M = window.__app.motion,
      mem = window.__zcMem,
      project = 0x10 << 21,
      addr = project + (8 << 7) + 0x3e;
    const valid = await M.auditSceneSpatialKnobs(0, 2);
    const changed = await M.auditSceneSpatialKnobs(0, 2, done => {
      if (done === 0) mem.set(addr + 1, 3);
    });
    mem.set(addr + 1, 1);
    const changedProject = await M.auditSceneSpatialKnobs(0, 2, done => {
      if (done === 1) mem.set(project, 88);
    });
    mem.set(project, 65);
    let cancelled = false;
    const aborted = await M.auditSceneSpatialKnobs(
      0,
      2,
      () => {
        cancelled = true;
      },
      () => cancelled
    );
    return {
      valid,
      changed,
      changedProject,
      aborted,
      writes: window.__out.filter(b => b[0] === 0xf0 && b[7] === 0x12).length
    };
  });
  assert.deepEqual(
    result.valid.clips.map(c => [c.track, c.clip, c.status]),
    [
      [0, 0, 'empty-active-steps'],
      [1, 1, 'motion']
    ]
  );
  assert.equal(result.changed.status, 'unknown');
  assert.equal(result.changedProject.status, 'unknown');
  assert.equal(result.aborted.status, 'unknown');
  assert.equal(result.writes, 0);
  assert.deepEqual(errors, []);
});

test('XYZ audit refuses a paired port of the wrong selected hardware family', async () => {
  const { page, errors } = await openApp({ storage: { 'mc-device': '101' } });
  await page.evaluate(async () => (window.__app.ensureAudio(), await window.__app.connectMidi()));
  await page.evaluate(() => {
    // The real app auto-selects MC-707 on connecting. Simulate an explicit
    // device-mode change after connection, leaving the old port attached.
    window.__app.hooks.matchDevice('MC-101');
    if (document.body.dataset.dev !== '101') throw Error('Wrong-mode fixture not established');
    window.__app.motion.motionTestOpen();
    window.__out.length = 0;
  });
  await page.click('#mtOv button:has-text("Audit scene range")');
  await page.waitForFunction(() =>
    /Scene-range audit unknown/.test(document.querySelector('#mtOv .sfOut').textContent)
  );
  const requests = await page.evaluate(
    () => window.__out.filter(b => b[0] === 0xf0 && (b[7] === 0x11 || b[7] === 0x12)).length
  );
  assert.equal(requests, 0);
  assert.deepEqual(errors, []);
});

import assert from 'node:assert/strict';
import { webkit, devices } from 'playwright-core';

const base = process.env.JABODEN_URL || 'http://localhost:5173';
const previewBase = process.env.JABODEN_PREVIEW_URL || '';

function overlaps(a, b, pad = 1) {
  if (!a || !b) return false;
  return !(
    a.x + a.width <= b.x + pad ||
    b.x + b.width <= a.x + pad ||
    a.y + a.height <= b.y + pad ||
    b.y + b.height <= a.y + pad
  );
}

const browser = await webkit.launch();
try {
  // 1. Desktop Safari WebKit verification (high preset + teleport texture leak check)
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 2,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error('[webkit-desktop pageerror]', e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID/.test(m.text())) {
        errors.push(m.text().slice(0, 300));
        console.error('[webkit-desktop console]', m.text().slice(0, 300));
      }
    });

    await page.addInitScript(() => {
      localStorage.setItem('jaboden.graphics.v1', 'high');
    });
    await page.route(/\/src\/main\.ts(\?.*)?$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        'function draw() {',
        'window.__safariProbe = { renderer, scene, camera, line, sound, draw }; function draw() {'
      );
      await route.fulfill({ response, body });
    });

    await page.goto(base + '/?line=bogor&station=7&from=7&to=8&time=61200');
    await page.waitForFunction(() => window.__safariProbe && !document.querySelector('#drive')?.disabled);

    const desktopInfo = await page.evaluate(async () => {
      const { renderer } = window.__safariProbe;
      const g = await import('/src/graphics.ts');
      const gl = renderer.getContext();
      const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      const effDpr = renderer.domElement.width / (renderer.domElement.clientWidth || 1);
      return {
        isWebKit: g.isWebKit,
        isIOS: g.isIOS,
        dprCap: g.graphics.dpr,
        maxPR: g.maxPixelRatio(),
        effectiveDpr: +effDpr.toFixed(3),
        msaa: g.effects.msaa,
        occlusion: g.effects.occlusion,
        isWebGL2,
        glError: gl.getError(),
        texturesStart: renderer.info.memory.textures,
        geometriesStart: renderer.info.memory.geometries,
      };
    });

    console.log('WebKit Desktop:', desktopInfo);
    assert.equal(desktopInfo.isWebKit, true, 'isWebKit should be true on Safari desktop');
    assert.equal(desktopInfo.isIOS, false, 'isIOS should be false on Safari macOS desktop');
    assert.equal(desktopInfo.isWebGL2, true, 'WebGL2 context must be active');
    assert.ok(desktopInfo.dprCap <= 1.5, `Desktop WebKit DPR cap ${desktopInfo.dprCap} > 1.5`);
    assert.ok(desktopInfo.effectiveDpr <= 1.55, `Effective DPR ${desktopInfo.effectiveDpr} > 1.55`);
    assert.equal(desktopInfo.msaa, 0, 'MSAA FBO must default to 0 on WebKit');
    assert.equal(desktopInfo.occlusion, 0, 'Occlusion culling must default to 0 on WebKit');
    assert.equal(desktopInfo.glError, 0, 'WebGL error detected on WebKit desktop');

    // Verify teleporting across major dense stations does not leak renderer.info.memory.textures
    const teleportStops = ['b0', 'c11', 'c16', 'c17', 'b7', 'b0', 'c11', 'b7'];
    const texHistory = [desktopInfo.texturesStart];
    for (const val of teleportStops) {
      await page.locator('#visit').click();
      await page.locator(`#station-list [data-value="${val}"]`).click();
      await page.waitForTimeout(250);
      const t = await page.evaluate(() => window.__safariProbe.renderer.info.memory.textures);
      texHistory.push(t);
    }
    console.log('WebKit Desktop teleport texture counts:', texHistory);
    // Returning to Manggarai (b7) a second time should not grow unboundedly vs first return to b7
    const firstReturnMri = texHistory[5];
    const secondReturnMri = texHistory[8];
    assert.ok(
      secondReturnMri <= firstReturnMri + 8,
      `Possible texture leak after repeated station teleports: ${JSON.stringify(texHistory)}`
    );

    assert.deepEqual(errors, [], `Desktop WebKit errors: ${JSON.stringify(errors)}`);
    await context.close();
  }

  // 2. iPhone iOS Safari emulation (DPR clamp <= 1.25, audio resume on tap, HUD portrait & landscape)
  {
    const iPhone = devices['iPhone 13'];
    const context = await browser.newContext({
      ...iPhone,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error('[webkit-ios pageerror]', e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID/.test(m.text())) {
        errors.push(m.text().slice(0, 300));
        console.error('[webkit-ios console]', m.text().slice(0, 300));
      }
    });

    await page.addInitScript(() => {
      // Track created AudioContexts so we can verify synchronous resume on tap.
      // Playwright's Windows WebKit build omits Web Audio; provide a minimal
      // spec-compliant stub so the synchronous gesture resume path is still verified.
      const OrigAC = window.AudioContext || window.webkitAudioContext;
      window.__audioContexts = [];
      window.__audioSyncResume = false;
      window.__audioStubbed = !OrigAC;
      if (OrigAC) {
        const Wrapped = function (...args) {
          const ctx = new OrigAC(...args);
          const origResume = ctx.resume.bind(ctx);
          ctx.resume = () => {
            window.__audioSyncResume = true;
            return origResume();
          };
          window.__audioContexts.push(ctx);
          return ctx;
        };
        Wrapped.prototype = OrigAC.prototype;
        if (window.AudioContext) window.AudioContext = Wrapped;
        if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
      } else {
        const param = () => ({
          value: 0,
          setValueAtTime() {},
          setTargetAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
          cancelScheduledValues() {},
        });
        const node = () => ({
          connect(dest) { return dest || node(); },
          disconnect() {},
          gain: param(),
          frequency: param(),
          Q: param(),
          detune: param(),
          playbackRate: param(),
          pan: param(),
          positionX: param(), positionY: param(), positionZ: param(),
          forwardX: param(), forwardY: param(), forwardZ: param(),
          upX: param(), upY: param(), upZ: param(),
          threshold: param(), ratio: param(), knee: param(), release: param(), attack: param(),
          delayTime: param(), offset: param(),
          start() {}, stop() {}, addEventListener() {},
        });
        class StubAudioContext {
          constructor() {
            this.state = 'suspended';
            this.currentTime = 0;
            this.sampleRate = 44100;
            this.destination = node();
            this.listener = node();
            window.__audioContexts.push(this);
          }
          resume() {
            window.__audioSyncResume = true;
            this.state = 'running';
            return Promise.resolve();
          }
          suspend() {
            this.state = 'suspended';
            return Promise.resolve();
          }
          close() {
            this.state = 'closed';
            return Promise.resolve();
          }
          createGain() { return node(); }
          createDelay() { return node(); }
          createChannelMerger() { return node(); }
          createChannelSplitter() { return node(); }
          createConstantSource() { return node(); }
          createDynamicsCompressor() { return node(); }
          createBiquadFilter() { return node(); }
          createStereoPanner() { return node(); }
          createPanner() { return node(); }
          createOscillator() { return node(); }
          createBufferSource() { return node(); }
          createConvolver() { return node(); }
          createWaveShaper() { return node(); }
          createBuffer(ch, len, sr) {
            return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) };
          }
          decodeAudioData() {
            return Promise.resolve(this.createBuffer(1, 4410, 44100));
          }
        }
        window.AudioContext = StubAudioContext;
      }
    });
    await page.route(/\/src\/main\.ts(\?.*)?$/, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        'function draw() {',
        'window.__iosProbe = { renderer, scene, camera, line, sound, draw }; function draw() {'
      );
      await route.fulfill({ response, body });
    });

    await page.goto(base + '/?line=bogor&station=7&from=7&to=8&time=61200');
    await page.waitForFunction(() => window.__iosProbe && !document.querySelector('#drive')?.disabled);

    const iosInfo = await page.evaluate(async () => {
      const { renderer } = window.__iosProbe;
      const g = await import('/src/graphics.ts');
      const gl = renderer.getContext();
      const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      const effDpr = renderer.domElement.width / (renderer.domElement.clientWidth || 1);
      const canvasStyle = getComputedStyle(renderer.domElement);
      return {
        isWebKit: g.isWebKit,
        isIOS: g.isIOS,
        dprCap: g.graphics.dpr,
        maxPR: g.maxPixelRatio(),
        effectiveDpr: +effDpr.toFixed(3),
        msaa: g.effects.msaa,
        occlusion: g.effects.occlusion,
        reflections: g.effects.reflections,
        fog: g.effects.fog,
        targetFps: g.graphics.target,
        isWebGL2,
        glError: gl.getError(),
        canvasTouchAction: canvasStyle.touchAction,
        texturesStart: renderer.info.memory.textures,
      };
    });

    console.log('WebKit iOS:', iosInfo);
    assert.equal(iosInfo.isIOS, true, 'isIOS must be true on iPhone emulation');
    assert.equal(iosInfo.isWebKit, true, 'isWebKit must be true on iPhone emulation');
    assert.equal(iosInfo.isWebGL2, true, 'WebGL2 context must be active on iOS');
    assert.ok(iosInfo.dprCap <= 1.25, `iOS DPR cap ${iosInfo.dprCap} > 1.25`);
    assert.ok(iosInfo.effectiveDpr <= 1.3, `iOS effective DPR ${iosInfo.effectiveDpr} > 1.3`);
    assert.equal(iosInfo.msaa, 0, 'MSAA must be 0 on iOS');
    assert.equal(iosInfo.occlusion, 0, 'Occlusion must be 0 on iOS');
    assert.equal(iosInfo.reflections, 0, 'SSR must default to 0 on iOS');
    assert.equal(iosInfo.fog, 0, 'Volumetric fog must default to 0 on iOS');
    assert.equal(iosInfo.glError, 0, 'WebGL error detected on iOS');
    assert.equal(iosInfo.canvasTouchAction, 'none', 'Canvas touch-action must be none');

    // Enter driving mode via tap (user gesture) and verify AudioContext resumes
    await page.locator('#drive').tap();
    await page.waitForSelector('[data-mode="driving"]');
    // Tap throttle/horn area to ensure gesture unlock fires
    await page.locator('[data-control="KeyW"]').tap();
    await page.waitForTimeout(250);

    const audioAndTouch = await page.evaluate(() => {
      const states = (window.__audioContexts || []).map((c) => c.state);
      const btn = document.querySelector('.cab-buttons button');
      const handleBtn = document.querySelector('.handles button');
      const bs = btn ? getComputedStyle(btn) : null;
      const hs = handleBtn ? getComputedStyle(handleBtn) : null;
      return {
        states,
        syncResume: Boolean(window.__audioSyncResume),
        stubbed: Boolean(window.__audioStubbed),
        cabTouchAction: bs?.touchAction,
        cabUserSelect: bs?.webkitUserSelect || bs?.userSelect,
        handleTouchAction: hs?.touchAction,
      };
    });
    console.log('WebKit iOS audio & touch:', audioAndTouch);
    assert.ok(
      audioAndTouch.syncResume && audioAndTouch.states.length > 0 && audioAndTouch.states.includes('running'),
      `AudioContext did not resume after tap: ${JSON.stringify(audioAndTouch)}`
    );
    assert.equal(audioAndTouch.cabTouchAction, 'none', 'Cab buttons must have touch-action: none');
    assert.equal(audioAndTouch.handleTouchAction, 'none', 'Handle buttons must have touch-action: none');

    // Check HUD non-overlap in iPhone portrait (390x844) and landscape (844x390)
    for (const [label, size] of [
      ['portrait', { width: 390, height: 844 }],
      ['landscape', { width: 844, height: 390 }],
    ]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(250);
      const boxes = await page.evaluate(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || el.hidden) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        };
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          readout: box('.readout'),
          actions: box('.hud-actions'),
          cabButtons: box('.cab-buttons'),
          handles: box('.handles'),
          minimap: box('#route-map'),
        };
      });
      console.log(`WebKit iOS HUD (${label}):`, boxes);
      assert.ok(boxes.readout && boxes.cabButtons && boxes.handles, `Missing HUD elements in ${label}`);
      // Keep bottom HUD inside visible viewport height (100dvh)
      assert.ok(
        boxes.cabButtons.y + boxes.cabButtons.height <= boxes.vh + 2,
        `Cab buttons clipped off bottom in ${label}: ${JSON.stringify(boxes.cabButtons)}`
      );
      assert.ok(
        boxes.handles.y + boxes.handles.height <= boxes.vh + 2,
        `Handles clipped off bottom in ${label}: ${JSON.stringify(boxes.handles)}`
      );
      assert.equal(
        overlaps(boxes.readout, boxes.actions),
        false,
        `Readout overlaps top actions in ${label}`
      );
      assert.equal(
        overlaps(boxes.readout, boxes.cabButtons),
        false,
        `Readout overlaps cab buttons in ${label}`
      );
      assert.equal(
        overlaps(boxes.handles, boxes.cabButtons),
        false,
        `Handles overlap cab buttons in ${label}`
      );
      if (boxes.minimap) {
        assert.equal(
          overlaps(boxes.minimap, boxes.cabButtons),
          false,
          `Minimap overlaps cab buttons in ${label}`
        );
      }
    }

    assert.deepEqual(errors, [], `iOS WebKit errors: ${JSON.stringify(errors)}`);
    await context.close();
  }

  // 3. Optional Service Worker 206 Range check when JABODEN_PREVIEW_URL is provided
  if (previewBase) {
    const context = await browser.newContext({ viewport: { width: 1024, height: 600 } });
    const page = await context.newPage();
    page.setDefaultTimeout(90000);
    await page.goto(previewBase);
    await page.waitForFunction(
      () =>
        document.querySelector('#offline-status')?.textContent?.includes('Siap dimainkan') &&
        Boolean(navigator.serviceWorker.controller)
    );
    const rangeResult = await page.evaluate(async () => {
      const key = (await caches.keys()).find((k) => k.startsWith('jaboden-offline-'));
      const keys = (await (await caches.open(key)).keys()).map((r) => r.url);
      const mp3 = keys.find((u) => u.endsWith('.mp3'));
      const res = await fetch(mp3, { headers: { Range: 'bytes=0-1023' } });
      const buf = await res.arrayBuffer();
      return {
        url: mp3,
        status: res.status,
        acceptRanges: res.headers.get('accept-ranges'),
        contentRange: res.headers.get('content-range'),
        contentLength: res.headers.get('content-length'),
        bytes: buf.byteLength,
      };
    });
    console.log('WebKit SW 206 Range:', rangeResult);
    assert.equal(rangeResult.status, 206, 'Service worker must serve 206 Partial Content for Range audio');
    assert.equal(rangeResult.acceptRanges, 'bytes');
    assert.ok(/^bytes 0-1023\/\d+$/.test(rangeResult.contentRange || ''), `Bad Content-Range: ${rangeResult.contentRange}`);
    assert.equal(rangeResult.bytes, 1024);
    await context.close();
  }

  console.log('PASS scripts/safari-check.mjs');
} finally {
  await browser.close();
}

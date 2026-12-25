// Run after npm run build. Keep diagnostic timing hooks out of the shipped app.
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { preview } from "vite";

const output = await mkdtemp(join(tmpdir(), "flight-trace-"));
const server = await preview({
  build: { outDir: process.argv[2] ?? "dist" },
  preview: { host: "127.0.0.1", port: 5180 },
});
let browser;
try {
  browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1440, height: 900 },
      deviceScaleFactor: mobile ? 3 : 1,
      isMobile: mobile,
      hasTouch: mobile,
    });
    await profile(page, mobile ? "mobile" : "desktop");
    await page.close();
  }
  console.log("Chrome traces and frame timings saved in", output);
} finally {
  await browser?.close();
  await server.close();
}

async function profile(page, name) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 40,
    downloadThroughput: 1250000,
    uploadThroughput: 500000,
  });
  await cdp.send("Performance.enable");
  const taskTime = async () => {
    const { metrics } = await cdp.send("Performance.getMetrics");
    return metrics.find((m) => m.name === "TaskDuration").value * 1000;
  };
  const traceEvents = [];
  cdp.on("Tracing.dataCollected", ({ value }) => traceEvents.push(...value));
  await cdp.send("Tracing.start", {
    categories:
      "devtools.timeline,disabled-by-default-devtools.timeline,blink.user_timing",
    transferMode: "ReportEvents",
  });
  await page.addInitScript(() => {
    const frames = [];
    window.flightProfile = { frames, programLogMs: 0 };
    const proto = WebGL2RenderingContext.prototype;
    const getLog = proto.getProgramInfoLog;
    proto.getProgramInfoLog = function (program) {
      const start = performance.now();
      const log = getLog.call(this, program);
      window.flightProfile.programLogMs += performance.now() - start;
      return log;
    };
    requestAnimationFrame(function record(timestamp) {
      frames.push(timestamp);
      requestAnimationFrame(record);
    });
    const observer = new MutationObserver(() => {
      if (document.querySelector(".aircraft.ready")) {
        performance.mark("aircraft-ready");
        window.flightProfile.ready = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.flightProfile.ready, undefined, {
    timeout: 15000,
  });
  await page.waitForTimeout(1000);
  const start = await taskTime();
  const timing = await page.evaluate(async () => {
    const profile = window.flightProfile;
    profile.scrollStart = performance.mark("flight-scroll-start").startTime;
    await new Promise((resolve) =>
      requestAnimationFrame(function step() {
        const fraction = (performance.now() - profile.scrollStart) / 2600;
        if (fraction >= 1) return resolve();
        scrollTo(0, fraction * innerHeight * 4);
        requestAnimationFrame(step);
      }),
    );
    performance.mark("flight-scroll-end");
    return profile;
  });
  const scrollTaskMs = (await taskTime()) - start;
  const complete = new Promise((resolve) =>
    cdp.once("Tracing.tracingComplete", resolve),
  );
  await cdp.send("Tracing.end");
  await complete;
  const frames = timing.frames.filter((t) => t >= timing.scrollStart);
  const intervals = frames.slice(1).map((t, i) => t - frames[i]);
  intervals.forEach((gap, i) => {
    if (gap > 25)
      console.log(
        name,
        "gap in ms",
        gap.toFixed(1),
        "starting at scroll ms",
        (frames[i] - timing.scrollStart).toFixed(1),
      );
  });
  intervals.sort((a, b) => a - b);
  // Measure the callback that submitted the aircraft, excluding the earlier
  // environment passes. Only count style work fully inside a flight callback.
  const mark = (label) => traceEvents.find((e) => e.name === label).ts;
  const ready = mark("aircraft-ready");
  const scroll = mark("flight-scroll-start");
  const end = mark("flight-scroll-end");
  const draws = traceEvents.filter(
    (e) =>
      e.name === "FunctionCall" &&
      e.dur &&
      e.args?.data?.url?.includes("/flight-"),
  );
  const first = draws
    .filter((e) => e.ts <= ready)
    .sort((a, b) => b.ts - a.ts)[0];
  const duringScroll = draws.filter((e) => e.ts >= scroll && e.ts <= end);
  const styleUpdates = traceEvents.filter(
    (e) =>
      e.name === "UpdateLayoutTree" &&
      e.dur &&
      duringScroll.some(
        (draw) =>
          draw.tid === e.tid &&
          e.ts >= draw.ts &&
          e.ts + e.dur <= draw.ts + draw.dur,
      ),
  );
  console.log(name, {
    firstRenderCallbackMs: first ? Math.round(first.dur / 1000) : null,
    nestedStyleUpdates: styleUpdates.length,
    readyMs: Math.round(timing.ready),
    programLogMs: Math.round(timing.programLogMs),
    scrollTaskMs: Math.round(scrollTaskMs),
    p95Ms: Math.round(intervals[Math.ceil(0.95 * intervals.length) - 1]),
    maxMs: Math.round(intervals.at(-1)),
  });
  await writeFile(
    join(output, name + ".json"),
    JSON.stringify({ traceEvents }),
  );
  await writeFile(
    join(output, name + "-frames.json"),
    JSON.stringify({ ...timing, scrollTaskMs }),
  );
}

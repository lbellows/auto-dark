// Auto Dark: inverts light pages, leaves dark pages alone.
(() => {
  const STYLE_ID = "auto-dark-style";
  const host = normalizeHost(location.hostname);
  if (!host) return;

  const MEDIA = "img:not(picture img), picture, video, canvas, iframe, embed, object";
  // Each [data-auto-dark-flip] toggles inversion again; media must end up
  // with an even number of inversions to show its real colours.
  const CSS = `
html {
  filter: invert(1) hue-rotate(180deg) !important;
}
${MEDIA}, [data-auto-dark-flip] {
  filter: invert(1) hue-rotate(180deg) !important;
}
[data-auto-dark-flip] :is(${MEDIA}) {
  filter: none !important;
}
[data-auto-dark-flip] [data-auto-dark-flip] :is(${MEDIA}) {
  filter: invert(1) hue-rotate(180deg) !important;
}
html[data-auto-dark-bg] {
  background-color: #fff !important;
}`;
  const FLIP = "data-auto-dark-flip";
  // Without an opaque root background the white canvas is not inverted.
  // Applied via an attribute so detection can ignore it without turning the
  // stylesheet off (that restyles the whole page, ~100 ms on big sites).
  const ROOT_BG = "data-auto-dark-bg";

  let enabled = true;
  let ignored = false;

  function normalizeHost(h) {
    return (h || "").toLowerCase().replace(/^www\./, "");
  }

  // ---------- colour detection ----------

  function parseColor(s) {
    const m = s && s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }

  function luminance({ r, g, b }) {
    const f = (c) => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }

  function bgOf(el) {
    if (el === document.documentElement && el.hasAttribute(ROOT_BG)) return null;
    const c = parseColor(getComputedStyle(el).backgroundColor);
    return c && c.a >= 0.5 ? c : null;
  }

  // Colour the browser paints when no element has a background.
  function canvasColor() {
    // A body background propagates to the canvas when <html> has none.
    const root = bgOf(document.documentElement) || (document.body && bgOf(document.body));
    if (root) return root;
    let scheme = getComputedStyle(document.documentElement).colorScheme || "";
    if (!scheme || scheme === "normal") {
      const meta = document.querySelector('meta[name="color-scheme"]');
      scheme = (meta && meta.content) || "";
    }
    const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
    const dark =
      (scheme.includes("dark") && !scheme.includes("light")) ||
      (scheme.includes("dark") && prefersDark);
    return dark ? { r: 28, g: 27, b: 34, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  }

  function backgroundBehind(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const c = bgOf(e);
      if (c) return c;
    }
    return canvasColor();
  }

  // Sample the visible background on a grid; dark if most samples are dark.
  function pageIsDark() {
    const w = innerWidth, h = innerHeight;
    const samples = [];
    for (const fx of [0.1, 0.5, 0.9]) {
      for (const fy of [0.1, 0.5, 0.9]) {
        const el = document.elementFromPoint(w * fx, h * fy);
        if (el) samples.push(backgroundBehind(el));
      }
    }
    if (!samples.length) samples.push(backgroundBehind(document.body || document.documentElement));
    const darkCount = samples.filter((c) => luminance(c) < 0.2).length;
    return darkCount > samples.length / 2;
  }

  function rootHasBackground() {
    return !!(bgOf(document.documentElement) || (document.body && bgOf(document.body)));
  }

  // ---------- apply / remove ----------

  // Large sections that are already dark (e.g. a black header on a white
  // page) are flipped back so they stay dark instead of turning white, and
  // large light bars inside those are flipped again. Two levels deep at most.
  // Subtrees narrower than half the viewport are skipped: their children
  // can't be wide enough to matter, which keeps the walk short.
  function markSections() {
    const minW = innerWidth * 0.5;
    const found = new Set();
    const walk = (parent, inverted, depth) => {
      for (let el = parent.firstElementChild; el; el = el.nextElementSibling) {
        const r = el.getBoundingClientRect();
        if (r.width < minW) continue;
        const c = r.height >= 20 && bgOf(el);
        const flip = c && (inverted ? luminance(c) < 0.2 : luminance(c) > 0.5);
        if (flip) {
          found.add(el);
          if (depth < 1) walk(el, !inverted, depth + 1);
        } else {
          walk(el, inverted, depth);
        }
      }
    };
    if (document.body) walk(document.body, true, 0);
    for (const el of document.querySelectorAll(`[${FLIP}]`)) {
      if (!found.has(el)) el.removeAttribute(FLIP);
    }
    for (const el of found) el.setAttribute(FLIP, "");
  }

  function apply(on, addRootBg) {
    let style = document.getElementById(STYLE_ID);
    if (!on) {
      if (style) style.remove();
      document.documentElement?.removeAttribute(ROOT_BG);
      return;
    }
    if (!style) {
      const parent = document.head || document.documentElement;
      if (!parent) return; // nothing parsed yet; the DOMContentLoaded check applies it
      style = document.createElement("style");
      style.id = STYLE_ID;
      parent.appendChild(style);
    }
    if (style.textContent !== CSS) style.textContent = CSS;
    const root = document.documentElement;
    if (addRootBg !== root.hasAttribute(ROOT_BG)) root.toggleAttribute(ROOT_BG, addRootBg);
  }

  function active() {
    return enabled && !ignored;
  }

  let lastDecision = null;
  function evaluate() {
    if (!active()) {
      apply(false);
      return;
    }
    // Computed colours ignore our filters, and bgOf() skips our root
    // background, so detection sees the page's own colours.
    const dark = pageIsDark();
    const addRootBg = !rootHasBackground();

    if (!dark) markSections();
    apply(!dark, addRootBg);
    const decision = dark ? "dark" : "light";
    if (decision !== lastDecision) {
      lastDecision = decision;
      browser.storage.local.set({ ["seen:" + host]: decision }).catch(() => {});
    }
  }

  function scheduleChecks() {
    const run = () => evaluate();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", run, { once: true });
    } else {
      run();
    }
    if (document.readyState !== "complete") {
      addEventListener("load", run, { once: true });
    }
    // Late-rendering apps (SPAs) often paint their real background after load.
    setTimeout(run, 1500);
  }

  // ---------- settings ----------

  async function init() {
    const [{ enabled: en = true, ignore = [] }, local] = await Promise.all([
      browser.storage.sync.get({ enabled: true, ignore: [] }),
      browser.storage.local.get("seen:" + host),
    ]);
    enabled = en;
    ignored = ignore.includes(host);

    // Use last visit's verdict so known-light sites don't flash white.
    if (active() && local["seen:" + host] !== "dark") apply(true, true);
    scheduleChecks();
  }

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes.enabled) enabled = changes.enabled.newValue !== false;
    if (changes.ignore) ignored = (changes.ignore.newValue || []).includes(host);
    if (changes.enabled || changes.ignore) evaluate();
  });

  // Popup asks what we decided for this page.
  browser.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "auto-dark-status") {
      return Promise.resolve({
        host,
        applied: !!document.getElementById(STYLE_ID),
        detected: lastDecision,
      });
    }
  });

  init();
})();

const $ = (id) => document.getElementById(id);
const normalizeHost = (h) => (h || "").toLowerCase().replace(/^www\./, "");

let host = "";
let tabId = null;

async function load() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  tabId = tab && tab.id;
  try {
    const url = new URL(tab.url);
    if (/^https?:|^file:/.test(url.protocol)) host = normalizeHost(url.hostname);
  } catch {}
  render();
}

async function render() {
  const { enabled, ignore } = await browser.storage.sync.get({ enabled: true, ignore: [] });
  $("enabled").checked = enabled;

  if (!host) {
    $("host").textContent = "This page can't be changed";
    $("status").textContent = "";
    $("toggleSite").hidden = true;
  } else {
    const isIgnored = ignore.includes(host);
    $("host").textContent = host;
    $("toggleSite").hidden = false;
    $("toggleSite").textContent = isIgnored ? "Enable on this site" : "Disable on this site";
    $("status").textContent = await statusText(enabled, isIgnored);
  }

  $("count").textContent = ignore.length;
  const ul = $("ignored");
  ul.replaceChildren();
  if (!ignore.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "None";
    ul.append(li);
  }
  for (const h of [...ignore].sort()) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = h;
    const btn = document.createElement("button");
    btn.textContent = "✕";
    btn.title = "Remove";
    btn.onclick = () => setIgnored(h, false);
    li.append(span, btn);
    ul.append(li);
  }
}

async function statusText(enabled, isIgnored) {
  if (!enabled) return "Off everywhere";
  if (isIgnored) return "Off on this site";
  try {
    const s = await browser.tabs.sendMessage(tabId, { type: "auto-dark-status" });
    if (s.applied) return "Converted to dark";
    if (s.detected === "dark") return "Already dark, left alone";
    return "Waiting for page";
  } catch {
    return "Reload the page to apply";
  }
}

async function setIgnored(h, value) {
  const { ignore } = await browser.storage.sync.get({ ignore: [] });
  const set = new Set(ignore);
  value ? set.add(h) : set.delete(h);
  await browser.storage.sync.set({ ignore: [...set] });
  // Content script reacts to the storage change; give it a moment before reading status.
  setTimeout(render, 100);
}

$("enabled").onchange = async (e) => {
  await browser.storage.sync.set({ enabled: e.target.checked });
  setTimeout(render, 100);
};

$("toggleSite").onclick = async () => {
  const { ignore } = await browser.storage.sync.get({ ignore: [] });
  setIgnored(host, !ignore.includes(host));
};

load();

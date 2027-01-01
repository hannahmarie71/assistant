"use strict";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const S = { session: null, busy: false, chats: [], run: 0 };
const log = $("log");
async function api(path, body) {
  let r; try { r = await fetch("/api/" + path, body && { method: "POST", headers: { "Content-Type": "application/json", "X-Assistant": "1" }, body: JSON.stringify(body) }); }
  catch { throw new Error("The assistant isn't running. Start it again."); }
  if (path === "chat" && r.ok) return r;
  const out = await r.json().catch(() => ({})); if (!r.ok) throw new Error(out.error || "That didn't work."); return out;
}
const bottom = () => { log.scrollTop = log.scrollHeight; };
function put(node) { log.querySelector(".hello")?.remove(); log.append(node); bottom(); return node; }
// Text is always shown as text, never as page code. Only ``` fences get their own box.
function write(node, text) { node.replaceChildren(...text.split("```").map((part, i) => i % 2 ? el("pre", "", part.replace(/^[\w+-]*\n/, "").replace(/\n$/, "")) : document.createTextNode(part.replace(/\*\*(.+?)\*\*/g, "$1")))); }
const oops = (e) => put(el("div", "error", e.message));
const IDEAS = ["What's on this week?", "Add an event"];
function hello() {
  const h = new Date().getHours(); const box = el("div", "hello"), logo = $("logo").cloneNode(true); logo.removeAttribute("id");
  box.append(logo, h < 12 ? "Good morning." : h < 18 ? "Good afternoon." : "Good evening.");
  const chips = el("div", "chips");
  for (const idea of IDEAS) { const b = el("button", "", idea); b.onclick = () => { if (S.busy) return; $("text").value = idea; grow(); send(); }; chips.append(b); }
  box.append(chips); log.replaceChildren(box);
}

function list() {
  const words = $("find").value.trim().toLowerCase(), today = new Date().toDateString(), box = $("chats"); box.replaceChildren(); let head = "";
  for (const c of S.chats.filter((x) => (x.title || "").toLowerCase().includes(words))) {
    const d = new Date(c.at), days = Math.round((new Date(today) - new Date(d.toDateString())) / 864e5), h = days < 1 ? "Today" : days < 2 ? "Yesterday" : days < 7 ? "This week" : d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (h !== head) box.append(el("h3", "", head = h));
    const row = el("div", "chat" + (c.session === S.session ? " on" : "")), open = el("button", ""), x = el("button", "drop", "Delete"); x.setAttribute("aria-label", "Delete " + c.title);
    open.append(el("span", "clip", c.title || "Chat")); // a button can't be a -webkit-box in Safari, so the span does the clamping
    open.onclick = () => show(c.session);
    x.onclick = async () => { if (!x.classList.contains("sure")) { x.classList.add("sure"); x.textContent = "Sure?"; setTimeout(() => { x.classList.remove("sure"); x.textContent = "Delete"; }, 3000); return; }
      if (S.busy && c.session === S.session) return; try { await api("forget", { chat: c.session }); if (c.session === S.session) await fresh(); await refresh(); } catch (e) { oops(e); } };
    row.append(open, x); box.append(row);
  }
}
async function refresh() { S.chats = (await api("chats")).chats; list(); }
async function show(id) {
  if (S.busy) return; try { const { turns } = await api("chat/" + id); S.session = id; log.replaceChildren(); turns.forEach((t) => { const n = el("div", t.role === "user" ? "me" : "it"); t.role === "user" ? n.textContent = t.content : write(n, t.content); log.append(n); }); list(); bottom(); $("text").focus(); } catch (e) { oops(e); }
}
async function fresh() { S.session = (await api("new", {})).session; hello(); list(); $("text").focus(); }

function offer(p) {
  const card = el("div", "offer"), yes = el("button", "solid", /^Delete/.test(p.text) ? "Delete it" : /^Change/.test(p.text) ? "Change it" : p.body != null ? "Send" : "Add it"), no = el("button", "quiet", "No"), session = S.session;
  card.append(el("p", "", p.text)); let words = null;
  if (p.body != null) { words = el("textarea", "letter"); words.value = p.body; words.setAttribute("aria-label", "Your reply"); card.append(words); }
  card.append(yes, no); put(card); if (words) { const fit = () => { words.style.height = "auto"; words.style.height = words.scrollHeight + 2 + "px"; }; words.oninput = fit; fit(); bottom(); }
  const go = async (ok) => { yes.disabled = no.disabled = true; if (words) words.readOnly = true; try { const r = await api("decide", { session, id: p.id, yes: ok, ...(words && { body: words.value }) }); card.replaceWith(el("div", "it", r.text)); } catch (e) { yes.disabled = no.disabled = false; if (words) words.readOnly = false; if (/Check Sent/.test(e.message)) card.remove(); oops(e); } };
  yes.onclick = () => { if (words && !yes.dataset.sure) { yes.dataset.sure = 1; yes.textContent = "Yes, send to " + p.text.split("\n")[1]; setTimeout(() => { delete yes.dataset.sure; yes.textContent = "Send"; }, 6000); return; } go(true); }; no.onclick = () => go(false);
}
async function send() {
  const text = $("text").value.trim(); if (!text || S.busy) return;
  S.busy = $("send").disabled = true; $("text").value = ""; grow(); log.querySelectorAll(".offer").forEach((n) => n.remove());
  put(el("div", "me", text)); const wait = put(el("div", "doing", "Thinking…")), out = el("div", "it"); let said = "", ended = false;
  try {
    const r = await api("chat", { session: S.session, text }), read = r.body.getReader(), dec = new TextDecoder(); let buf = "";
    for (;;) {
      const { done, value } = await read.read(); if (done) break; buf += dec.decode(value, { stream: true }); const lines = buf.split("\n"); buf = lines.pop();
      for (const line of lines) {
        const m = JSON.parse(line), near = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
        if (m.doing) { wait.textContent = m.doing + "…"; put(wait); }
        if (m.clear) { said = ""; out.remove(); }
        if (m.text) { said += m.text; if (said.trim()) { wait.remove(); if (!out.isConnected) log.append(out); write(out, said.trimStart()); } }
        if (m.error) { ended = true; wait.remove(); oops(new Error(m.error)); }
        if (m.done != null) { ended = true; wait.remove(); if (!out.isConnected) log.append(out); write(out, m.done); if (m.learned.length) put(el("div", "learned", "Remembered: " + m.learned.join(" "))); if (m.proposal) offer(m.proposal); }
        if (near) bottom();
      }
    }
    if (!ended) throw new Error("The answer was cut off. Try again.");
  } catch (e) { wait.remove(); oops(e); }
  S.busy = $("send").disabled = false; refresh().catch(() => {}); $("text").focus();
}
function grow() { const t = $("text"); t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }
$("text").oninput = grow; $("text").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } };
$("form").onsubmit = (e) => { e.preventDefault(); send(); };
$("new").onclick = () => { if (!S.busy) fresh().catch(oops); }; $("find").oninput = list; $("menu").onclick = () => document.body.classList.toggle("wide");
$("model").onchange = async () => { try { await api("model", { model: $("model").value }); } catch (e) { oops(e); } };
$("memory").onclick = async () => { try { const { facts } = await api("memory"); $("facts").replaceChildren(...(facts.length ? facts.map((f) => { const li = el("li", "", ""), b = el("button", "quiet", "Forget"); b.onclick = async () => { await api("forget", { fact: f.id }); li.remove(); }; li.append(el("span", "", f.fact), b); return li; }) : [el("li", "quiet", "Nothing yet.")])); $("wipe").textContent = "Erase all chats and memory"; delete $("wipe").dataset.sure; $("known").showModal(); } catch (e) { oops(e); } };
$("close").onclick = () => $("known").close();
$("wipe").onclick = async () => { if (!$("wipe").dataset.sure) { $("wipe").dataset.sure = 1; $("wipe").textContent = "Erase everything for good?"; return; } if (S.busy) return; await api("forget", { all: true }); $("known").close(); await fresh(); await refresh(); };
const theme = (t) => { document.documentElement.dataset.theme = t; try { localStorage.theme = t; } catch {} };
let saved; try { saved = localStorage.theme; } catch {} theme(saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
$("theme").onclick = () => theme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
(async () => { hello(); try { const s = await api("start"); S.session = s.session; S.chats = s.chats; $("model").replaceChildren(...(s.models.includes(s.model) ? s.models : [s.model, ...s.models]).map((m) => new Option(m, m))); $("model").value = s.model; list(); if (!s.models.length) oops(new Error("Ollama isn't running. Open it, then reload this page.")); } catch (e) { oops(e); } })();

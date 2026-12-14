// 日報のエディタの画面。API（editor/api.mjs）だけを叩く。手元（server.mjs）でも、ネットに置いたもの（worker/worker.mjs）でも、同じ画面。
// 書きかけは、保存するまでブラウザ（localStorage）に日付ごとに控えてある。ほかの日へ移っても、閉じても、消えない。
// 「保存」した先は、手元ではファイル、ネットでは Cloudflare KV（ほかの端末から続きを書ける）。

import { shrink } from "/shrink.js";

const $ = (id) => document.getElementById(id);
const el = {
  date: $("date"),
  openList: $("open-list"),
  openHelp: $("open-help"),
  help: $("help"),
  closeHelp: $("close-help"),
  status: $("status"),
  revert: $("revert"),
  draft: $("draft"),
  image: $("image"),
  file: $("file"),
  save: $("save"),
  publish: $("publish"),
  panes: $("panes"),
  tabWrite: $("tab-write"),
  tabView: $("tab-view"),
  title: $("title"),
  body: $("body"),
  paneView: $("pane-view"),
  pvDay: $("pv-day"),
  pvTitle: $("pv-title"),
  pvBody: $("pv-body"),
  list: $("list"),
  filter: $("filter"),
  closeList: $("close-list"),
  showRemoved: $("show-removed"),
  rows: $("rows"),
  terms: $("terms"),
  thumb: $("thumb"),
  thumbs: $("thumbs"),
};

async function api(method, url, body, type) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? {} : { "content-type": type || "application/json" },
    body: body === undefined ? undefined : type ? body : JSON.stringify(body),
  }).catch(() => {
    // 電波がないときと、ネットのエディタで入口の鍵が切れたとき（入り直しの頁へ飛ばされて、ここには返ってこない）
    throw new Error("つながらない。頁を読み込み直す");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || (res.status === 403 ? "通してもらえなかった。頁を読み込み直す" : `うまくいかなかった（${res.status}）`));
  return data;
}

// ---------- いま開いている日 ----------
const st = {
  date: "",
  exists: false, // ファイルが既にあるか
  saved: { title: "", draft: false, body: "" }, // ファイルにある中身
  rev: undefined, // 保存してある中身の名前（ネットのエディタだけ。保存のときに送り返して、ほかの端末の保存とぶつかっていないかを見てもらう）
  note: null, // 帯に出す一言 { text, kind }
  busy: false,
  fresh: false, // 開いた直後で、まだプレビューを出していない
  push: true,
  kind: "local", // "web" なら、ネットに置いたエディタ
  terms: [],
  thumb: "", // サムネ。"" は本文の最初の画像、"icon" はアイコン、パスはその画像。公開のときに選ぶ
};

const pad = (n) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= "2000-01-01" && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const dots = (date) => date.replaceAll("-", ".");
const yobi = (date) => "日月火水木金土"[new Date(`${date}T00:00:00Z`).getUTCDay()];

// 本文は、頭の空行と末尾の空白を落とした形で比べる（サーバーと同じ）
const tidy = (s) => s.replace(/\r\n?/g, "\n").replace(/^\n+/, "").replace(/\s+$/, "");
const view = () => ({ title: el.title.value, draft: el.draft.checked, thumbnail: st.thumb, body: tidy(el.body.value) });
const same = (a, b) => a.title === b.title && a.draft === b.draft && (a.thumbnail ?? "") === (b.thumbnail ?? "") && tidy(a.body) === tidy(b.body);
const dirty = () => !same(view(), st.saved);

// 書きかけの控え
const KEY = "diary-editor:";
const backup = {
  read(date) {
    try {
      return JSON.parse(localStorage.getItem(KEY + date));
    } catch {
      return null;
    }
  },
  write(date, v) {
    try {
      localStorage.setItem(KEY + date, JSON.stringify(v));
    } catch {}
  },
  drop(date) {
    try {
      localStorage.removeItem(KEY + date);
    } catch {}
  },
  dates() {
    try {
      return Object.keys(localStorage)
        .filter((k) => k.startsWith(KEY))
        .map((k) => k.slice(KEY.length));
    } catch {
      return [];
    }
  },
};

function say(text, kind = "") {
  st.note = text ? { text, kind } : null;
  refresh();
}

// 帯の表示を、今の状態に合わせる
function refresh() {
  const d = dirty();
  const note = st.note ?? (d ? { text: "未保存", kind: "dirty" } : { text: "", kind: "" });
  el.status.textContent = note.text;
  el.status.dataset.kind = note.kind;
  el.revert.hidden = !(d && st.exists) || st.busy;
  el.save.toggleAttribute("data-dirty", d);
  el.save.disabled = el.publish.disabled = el.image.disabled = st.busy;
}

// 書き換わるたびに呼ぶ
function changed() {
  st.note = null;
  if (dirty()) backup.write(st.date, { title: el.title.value, draft: el.draft.checked, thumbnail: st.thumb, body: el.body.value });
  else backup.drop(st.date);
  refresh();
  schedulePreview();
}

function fill(v) {
  st.thumb = v.thumbnail ?? "";
  el.title.value = v.title;
  el.draft.checked = v.draft;
  el.body.value = v.body;
}

// まだ何もない日の書き出し。頭に前回の日報へのリンク、続けて template.md（書き換えれば次から変わる）
let template;
async function starter(date) {
  template ??= await fetch("template.md", { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""), () => "");
  const prev = (await api("GET", "/api/list"))
    .filter((r) => r.date < date && !r.draft)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const link = prev ? `前回: [${[prev.date.replaceAll("-", "/"), prev.title].filter(Boolean).join(" ")}](/diary/${prev.date}/)\n\n` : "";
  return link + template.replace(/\r\n/g, "\n");
}

// carry は、前の日から持ってきた書きかけ（まだファイルのない日どうしを移るとき）
async function open(date, carry = null) {
  const e = await api("GET", `/api/entry/${date}`);
  let shown = carry ?? backup.read(date) ?? { title: e.title, draft: e.draft, thumbnail: e.thumbnail, body: e.body };
  let body = e.body;
  // 本文が空なら書き出しを入れる（題だけ書いた日も）。まだファイルのない日は「ファイルにある中身」として持ち、
  // 触らずにほかの日へ移っても未保存にならないようにする
  if (!(shown.body ?? "").trim()) {
    const start = await starter(date).catch(() => "");
    if (!e.exists) body = start;
    shown = { ...shown, body: start };
  }
  st.date = date;
  st.exists = e.exists;
  st.saved = { title: e.title, draft: e.draft, thumbnail: e.thumbnail ?? "", body };
  st.rev = e.rev;
  fill(shown);
  el.date.value = date;
  history.replaceState(null, "", `#${date}`);
  document.title = `${dots(date)}｜日報を書く`;
  el.body.scrollTop = 0;
  el.paneView.scrollTop = 0;
  st.fresh = true;
  hideTerms();
  changed();
}

async function run(job) {
  if (st.busy) return;
  st.busy = true;
  refresh();
  try {
    await job();
  } catch (e) {
    st.note = { text: e.message, kind: "error" };
  } finally {
    st.busy = false;
    refresh();
  }
}

async function save() {
  const v = view();
  const r = await api("PUT", `/api/entry/${st.date}`, { ...v, rev: st.rev });
  st.rev = r.rev;
  st.exists = true;
  st.saved = v;
  backup.drop(st.date);
  st.note = { text: "保存した", kind: "" };
}

// 本文にある画像（../../assets/diary/… のもの）を、出てくる順に
const imagesIn = (body) => [...new Set([...body.matchAll(/!\[[^\]]*\]\((\.\.\/\.\.\/assets\/diary\/[^)\s]+)\)/g)].map((m) => m[1]))];

// サムネを選ぶ。押したものを返す。選ばずに閉じたら null
function pickThumb(images) {
  const now = st.thumb === "icon" ? "icon" : images.includes(st.thumb) ? st.thumb : images[0];
  const choices = [{ value: "icon", src: "/icon-512.png", label: "アイコン" }, ...images.map((p, i) => ({ value: p, src: p.slice("../..".length), label: `画像 ${i + 1}` }))];
  el.thumbs.replaceChildren(
    ...choices.map((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "e-thumb-opt";
      b.dataset.value = c.value;
      b.setAttribute("aria-pressed", String(c.value === now));
      b.setAttribute("aria-label", c.label);
      const img = document.createElement("img");
      img.src = c.src;
      img.alt = "";
      img.loading = "lazy";
      b.append(img);
      return b;
    }),
  );
  return new Promise((resolve) => {
    let picked = null;
    const onClick = (e) => {
      const b = e.target.closest(".e-thumb-opt");
      if (!b) return void (e.target === el.thumb && el.thumb.close()); // 外側の暗いところ
      picked = b.dataset.value;
      el.thumb.close();
    };
    el.thumb.addEventListener("click", onClick);
    el.thumb.addEventListener(
      "close",
      () => {
        el.thumb.removeEventListener("click", onClick);
        // 最初の画像は「何も書かない」で表す（本文の最初の画像を使う、と同じ）
        resolve(picked === null ? null : picked === images[0] ? "" : picked);
      },
      { once: true },
    );
    el.thumb.showModal();
  });
}

async function publish() {
  if (el.draft.checked) throw new Error("下書きを外すと公開できる");
  // 本文に画像があれば、サムネを選んでから公開する。なければアイコン（何も書かない）
  const images = imagesIn(el.body.value);
  if (images.length) {
    const pick = await pickThumb(images);
    if (pick === null) return void (st.note = { text: "公開をやめた", kind: "" });
    st.thumb = pick;
  } else st.thumb = "";
  if (dirty() || !st.exists) await save();
  const r = await api("POST", `/api/publish/${st.date}`);
  const where = r.branch === "main" ? "" : `（${r.branch} に送った。サイトに出るのは main）`;
  const text = r.pushed
    ? r.committed
      ? `公開した${where}`
      : st.kind === "web"
        ? "新しい変更はなかった"
        : `送った。新しい変更はなかった${where}`
    : r.committed
      ? "コミットした（push は止めてある）"
      : "新しい変更はなかった（push は止めてある）";
  st.note = { text, kind: "" };
}

el.save.addEventListener("click", () => run(save));
el.publish.addEventListener("click", () => run(publish));
el.revert.addEventListener("click", () => {
  if (!confirm("保存してある中身に戻す。今の書きかけは消える")) return;
  fill(st.saved);
  changed();
});
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    run(save);
  }
});
for (const input of [el.title, el.body]) input.addEventListener("input", changed);
el.draft.addEventListener("change", changed);

// 日付は、打っている途中にも値が変わる（日を「1」「13」と打つと二度）。少し待ってから、落ち着いた値で開く
let dateTimer = 0;
function followDate() {
  clearTimeout(dateTimer);
  const date = el.date.value;
  if (date === st.date) return;
  if (!isDate(date)) return void (document.activeElement === el.date || (el.date.value = st.date));
  if (st.busy) return void (dateTimer = setTimeout(followDate, 200));
  run(async () => {
    // まだファイルのない日に書いたものは、移る先もまだ何もない日なら、そのまま持っていく（日付を直しただけ、の場合）
    let carry = null;
    if (!st.exists && dirty() && !backup.read(date) && !(await api("GET", `/api/entry/${date}`)).exists) {
      carry = { title: el.title.value, draft: el.draft.checked, body: el.body.value };
      backup.drop(st.date);
    }
    await open(date, carry);
  });
}
el.date.addEventListener("change", () => {
  clearTimeout(dateTimer);
  dateTimer = setTimeout(followDate, 350);
});
el.date.addEventListener("blur", followDate);

// ---------- プレビュー ----------
let pvTimer = 0;
let pvSeq = 0;
function schedulePreview() {
  el.pvDay.dateTime = st.date;
  el.pvDay.innerHTML = `${dots(st.date)}<span class="d-yobi">${yobi(st.date)}</span>`;
  el.pvTitle.textContent = el.title.value;
  clearTimeout(pvTimer);
  pvTimer = setTimeout(renderPreview, 120);
}
async function renderPreview() {
  const seq = ++pvSeq;
  try {
    const { html } = await api("POST", "/api/preview", { body: el.body.value });
    if (seq !== pvSeq) return;
    patch(el.pvBody, html);
    // 開いた直後は、書く欄の位置（続きを書けるよう末尾にいることがある）に合わせる
    if (st.fresh) followScroll();
    st.fresh = false;
  } catch {
    // 変換に失敗したら、前の表示のままにしておく
  }
}
// 変わったところだけを差し替える（打つたびに画像が読み直されて、がたつかないように）。
// 比べるのは、入れたときの HTML。入れたあとで変わったもの（画像が読めずに枠を外したリンクの札）も、同じなら入れ直さない
const pvSource = new WeakMap();
const sourceOf = (node) => node.nodeType + (node.outerHTML ?? node.nodeValue);
function patch(root, html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const next = [...tpl.content.childNodes];
  const cur = [...root.childNodes];
  const want = next.map(sourceOf);
  const same = (i, j) => (pvSource.get(cur[i]) ?? sourceOf(cur[i])) === want[j];
  let a = 0;
  while (a < cur.length && a < next.length && same(a, a)) a++;
  let b = 0;
  while (b < cur.length - a && b < next.length - a && same(cur.length - 1 - b, next.length - 1 - b)) b++;
  for (let i = a; i < cur.length - b; i++) cur[i].remove();
  const ref = cur[cur.length - b] ?? null;
  for (let i = a; i < next.length - b; i++) {
    pvSource.set(next[i], want[i]);
    root.insertBefore(next[i], ref);
  }
}
// プレビューの中のリンクは、外へのものだけ別のタブで開く（サイトの中の頁は、エディタにはない）
el.pvBody.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (!a) return;
  e.preventDefault();
  if (/^https?:\/\//.test(a.getAttribute("href"))) window.open(a.href, "_blank", "noopener");
});
// 書く欄を送ったら、見る欄も同じ割合のところへ送る
function followScroll() {
  const max = el.body.scrollHeight - el.body.clientHeight;
  if (max > 0) el.paneView.scrollTop = (el.body.scrollTop / max) * (el.paneView.scrollHeight - el.paneView.clientHeight);
}
el.body.addEventListener("scroll", () => {
  followScroll();
  placeTerms();
});

// スマホの幅のタブ
function showTab(name) {
  el.panes.dataset.tab = name;
  el.tabWrite.setAttribute("aria-selected", String(name === "write"));
  el.tabView.setAttribute("aria-selected", String(name === "view"));
}
el.tabWrite.addEventListener("click", () => showTab("write"));
el.tabView.addEventListener("click", () => {
  // 隠れている間は欄の高さが測れないので、切り替える前に書く欄の位置を覚えておく
  const max = el.body.scrollHeight - el.body.clientHeight;
  const ratio = max > 0 ? el.body.scrollTop / max : 0;
  showTab("view");
  el.paneView.scrollTop = ratio * (el.paneView.scrollHeight - el.paneView.clientHeight);
});

// ---------- 本文に字を入れる ----------
// execCommand で入れると、Ctrl+Z で戻せる。使えないとき（欄が隠れているときなど）は直に書き換える
function insertText(text, start = el.body.selectionStart, end = el.body.selectionEnd) {
  el.body.focus();
  el.body.setSelectionRange(start, end);
  if (document.activeElement === el.body && document.execCommand("insertText", false, text)) return;
  el.body.setRangeText(text, start, end, "end");
  changed();
}

// ---------- 画像 ----------
async function addImages(files) {
  const images = [...files].filter((f) => f.type.startsWith("image/"));
  if (!images.length) return;
  await run(async () => {
    for (const f of images) {
      st.note = { text: "画像を入れている…", kind: "" };
      refresh();
      // 縮めるのは、ここ（ブラウザ）でやる。サーバーは、届いたものを置くだけ
      const { blob, name } = await shrink(f);
      const { markdown } = await api("PUT", `/api/image/${st.date}/${name}`, blob, blob.type);
      // 画像は前後を一行ずつ空けて、独りの段落にする
      const t = el.body.value;
      const before = t.slice(0, el.body.selectionStart);
      const after = t.slice(el.body.selectionEnd);
      const pre = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
      const post = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
      insertText(pre + markdown + post);
    }
    st.note = null;
  });
  changed();
}
el.image.addEventListener("click", () => el.file.click());
el.file.addEventListener("change", () => {
  addImages(el.file.files);
  el.file.value = "";
});
el.body.addEventListener("paste", (e) => {
  const data = e.clipboardData;
  // 字と一緒に画像が付いてくるもの（表計算やワープロからの貼り付け）は、字のほうを貼る
  if (!data || data.getData("text/plain")) return;
  const images = [...data.files].filter((f) => f.type.startsWith("image/"));
  if (!images.length) return;
  e.preventDefault();
  addImages(images);
});
const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes("Files");
addEventListener("dragover", (e) => {
  if (hasFiles(e)) e.preventDefault();
});
addEventListener("drop", (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  addImages(e.dataTransfer.files);
});

// ---------- [[語]] の候補 ----------
let termPick = 0;
let termShown = [];
const termQuery = () => {
  if (el.body.selectionStart !== el.body.selectionEnd) return null;
  const m = el.body.value.slice(0, el.body.selectionStart).match(/\[\[([^\[\]\n]*)$/);
  return m ? { text: m[1], start: el.body.selectionStart - m[1].length } : null;
};
function hideTerms() {
  el.terms.hidden = true;
  termShown = [];
}
function updateTerms() {
  const q = termQuery();
  if (!q) return hideTerms();
  // 候補は、これまでの日報と言葉の一覧にある語と、いま書いている本文の中の語
  const mine = [...el.body.value.matchAll(/\[\[([^\[\]\n]+)\]\]/g)].map((m) => m[1].trim());
  const all = [...new Set([...mine, ...st.terms])].filter((t) => t && t !== q.text);
  const key = q.text.trim().toLowerCase();
  const head = all.filter((t) => t.toLowerCase().startsWith(key));
  const rest = all.filter((t) => !t.toLowerCase().startsWith(key) && t.toLowerCase().includes(key));
  termShown = [...head, ...rest].slice(0, 30);
  if (!termShown.length) return hideTerms();
  termPick = 0;
  el.terms.replaceChildren(
    ...termShown.map((t, i) => {
      const li = document.createElement("li");
      li.role = "option";
      li.textContent = t;
      li.dataset.i = i;
      li.setAttribute("aria-selected", String(i === 0));
      return li;
    }),
  );
  el.terms.hidden = false;
  el.terms.scrollTop = 0;
  placeTerms();
}
function moveTerm(step) {
  termPick = (termPick + step + termShown.length) % termShown.length;
  [...el.terms.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === termPick)));
  el.terms.children[termPick].scrollIntoView({ block: "nearest" });
}
function pickTerm(i = termPick) {
  const q = termQuery();
  const term = termShown[i];
  hideTerms();
  if (!q || !term) return;
  const closed = el.body.value.slice(el.body.selectionStart).startsWith("]]");
  insertText(term + (closed ? "" : "]]"), q.start, el.body.selectionStart);
  if (closed) el.body.setSelectionRange(el.body.selectionStart + 2, el.body.selectionStart + 2);
  hideTerms();
}
// 本文の欄と同じ字組みの写しを作って、カーソルの場所を測る
function caretRect() {
  const cs = getComputedStyle(el.body);
  const mirror = document.createElement("div");
  for (const p of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "overflowWrap", "tabSize", "boxSizing"]) {
    mirror.style[p] = cs[p];
  }
  Object.assign(mirror.style, { position: "absolute", visibility: "hidden", top: "0", left: "-9999px", whiteSpace: "pre-wrap", width: `${el.body.clientWidth}px` });
  mirror.textContent = el.body.value.slice(0, el.body.selectionStart);
  const mark = document.createElement("span");
  mark.textContent = "​";
  mirror.append(mark);
  document.body.append(mirror);
  const box = el.body.getBoundingClientRect();
  const rect = { left: box.left + mark.offsetLeft, top: box.top + mark.offsetTop - el.body.scrollTop, height: mark.offsetHeight };
  mirror.remove();
  return rect;
}
function placeTerms() {
  if (el.terms.hidden) return;
  const c = caretRect();
  const w = el.terms.offsetWidth;
  const h = el.terms.offsetHeight;
  const vw = document.documentElement.clientWidth;
  const vh = window.visualViewport?.height ?? innerHeight;
  const below = c.top + c.height + 4;
  el.terms.style.left = `${Math.max(8, Math.min(c.left, vw - w - 8))}px`;
  el.terms.style.top = `${below + h <= vh - 8 ? below : Math.max(8, c.top - h - 4)}px`;
}
el.body.addEventListener("input", updateTerms);
el.body.addEventListener("click", updateTerms);
el.body.addEventListener("blur", hideTerms);
el.body.addEventListener("keyup", (e) => {
  if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) updateTerms();
});
el.body.addEventListener("keydown", (e) => {
  // 変換を確かめている間の Enter は、変換のもの
  if (el.terms.hidden || e.isComposing) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    moveTerm(e.key === "ArrowDown" ? 1 : -1);
  } else if (e.key === "Enter" || e.key === "Tab") {
    e.preventDefault();
    pickTerm();
  } else if (e.key === "Escape") {
    e.preventDefault();
    hideTerms();
  }
});
// 候補を押しても、本文の欄からカーソルが外れないようにする
el.terms.addEventListener("pointerdown", (e) => e.preventDefault());
el.terms.addEventListener("click", (e) => {
  const li = e.target.closest("li");
  if (li) pickTerm(Number(li.dataset.i));
});

// ---------- 一覧 ----------
let listed = [];
let removedRows = null; // 「消した日」を見ている間だけ、消した日の一覧が入る
function drawRows() {
  const key = el.filter.value.trim().toLowerCase();
  if (removedRows) return drawRemoved(key);
  const rows = listed.filter((r) => !key || r.date.includes(key) || dots(r.date).includes(key) || r.title.toLowerCase().includes(key));
  el.rows.replaceChildren(
    ...rows.map((r) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.date = r.date;
      if (r.date === st.date) b.setAttribute("aria-current", "true");
      const date = Object.assign(document.createElement("span"), { className: "r-date num", textContent: dots(r.date) });
      const title = Object.assign(document.createElement("span"), { className: "r-title", textContent: r.title });
      const mark = Object.assign(document.createElement("span"), { className: "r-mark", textContent: r.mark });
      b.append(date, title, mark);
      li.append(b);
      // 消すのは、開いている日だけ（ほかの日を押し間違えて消さないように）
      if (r.date === st.date && st.exists) {
        const del = Object.assign(document.createElement("button"), { type: "button", className: "r-del", textContent: "消す" });
        del.dataset.del = r.date;
        li.append(del);
      }
      return li;
    }),
  );
}
function drawRemoved(key) {
  const rows = removedRows.filter((r) => !key || r.date.includes(key) || dots(r.date).includes(key) || r.title.toLowerCase().includes(key));
  if (!rows.length) {
    const li = Object.assign(document.createElement("li"), { className: "r-empty", textContent: "消した日はない" });
    return el.rows.replaceChildren(li);
  }
  el.rows.replaceChildren(
    ...rows.map((r) => {
      const li = document.createElement("li");
      const row = Object.assign(document.createElement("div"), { className: "r-row" });
      const date = Object.assign(document.createElement("span"), { className: "r-date num", textContent: dots(r.date) });
      const title = Object.assign(document.createElement("span"), { className: "r-title", textContent: r.title });
      row.append(date, title);
      const back = Object.assign(document.createElement("button"), { type: "button", className: "r-del", textContent: "戻す" });
      back.dataset.restore = r.date;
      li.append(row, back);
      return li;
    }),
  );
}
async function toggleRemoved() {
  removedRows = removedRows ? null : await api("GET", "/api/removed");
  el.showRemoved.setAttribute("aria-pressed", String(!!removedRows));
  el.filter.value = "";
  drawRows();
}
async function restore(date) {
  await api("POST", `/api/restore/${date}`);
  backup.drop(date);
  removedRows = null;
  el.showRemoved.setAttribute("aria-pressed", "false");
  el.list.close();
  await open(date);
  st.note = { text: "戻した。サイトに出すには「公開」", kind: "" };
}

async function openList() {
  removedRows = null;
  el.showRemoved.setAttribute("aria-pressed", "false");
  const saved = await api("GET", "/api/list");
  const unsaved = new Set(backup.dates());
  const known = new Set(saved.map((r) => r.date));
  // ファイルのある日に、今日と、まだ保存していない書きかけの日を足す
  const extra = [...new Set([today(), ...unsaved])].filter((d) => !known.has(d)).map((date) => ({ date, title: backup.read(date)?.title ?? "", draft: false }));
  listed = [...saved, ...extra]
    .sort((a, b) => b.date.localeCompare(a.date))
    // 「未公開」は、ネットのエディタで、保存したまま公開していない日
    .map((r) => ({ ...r, mark: unsaved.has(r.date) ? "未保存" : r.draft ? "下書き" : r.pending ? "未公開" : !known.has(r.date) ? "今日" : "" }));
  el.filter.value = "";
  drawRows();
  el.list.showModal();
  // 開いている日の行から始める（探す欄から始めると、スマホで字を打つ板が出てしまう）
  const here = el.rows.querySelector('[aria-current="true"]');
  here?.scrollIntoView({ block: "center" });
  here?.focus();
}
el.openList.addEventListener("click", () => run(openList));
el.closeList.addEventListener("click", () => el.list.close());
el.filter.addEventListener("input", drawRows);
el.showRemoved.addEventListener("click", () => run(toggleRemoved));
el.list.addEventListener("click", (e) => {
  if (e.target === el.list) return el.list.close(); // 外側の暗いところ
  const del = e.target.closest("button[data-del]");
  if (del) return run(() => remove(del.dataset.del));
  const back = e.target.closest("button[data-restore]");
  if (back) return run(() => restore(back.dataset.restore));
  const b = e.target.closest("button[data-date]");
  if (!b) return;
  el.list.close();
  run(() => open(b.dataset.date));
});

async function remove(date) {
  const title = st.saved.title || "（題なし）";
  if (!confirm(`${dots(date)}「${title}」を消す。${st.push ? "公開してあれば、サイトからも消える" : "公開してあれば、消したことを commit する（push は止めてある）"}。公開した日は「消した日」から戻せる。保存しただけの日は戻せない`)) return;
  const r = await api("DELETE", `/api/entry/${date}`);
  backup.drop(date);
  el.list.close();
  await open(date);
  st.note = { text: r.pushed ? "消した。サイトからも消える" : r.committed ? "消した（commit まで。push は止めてある）" : "消した", kind: "" };
}

// ---------- 記法 ----------
$("close-thumb").addEventListener("click", () => el.thumb.close());
el.openHelp.addEventListener("click", () => el.help.showModal());
el.closeHelp.addEventListener("click", () => el.help.close());
el.help.addEventListener("click", (e) => {
  if (e.target === el.help) el.help.close(); // 外側の暗いところ
});

// ---------- はじめる ----------
// スマホで字を打つ板が出たとき、画面の見えている高さに合わせる
window.visualViewport?.addEventListener("resize", () => {
  document.body.style.height = `${window.visualViewport.height}px`;
  placeTerms();
});

run(async () => {
  const info = await api("GET", "/api/info");
  st.push = info.push;
  st.kind = info.kind;
  if (!info.push) el.publish.title = "push は止めてある（commit まで）";
  api("GET", "/api/terms").then((t) => (st.terms = t)).catch(() => {});
  const fromHash = location.hash.slice(1);
  await open(isDate(fromHash) ? fromHash : today());
  el.body.focus();
});

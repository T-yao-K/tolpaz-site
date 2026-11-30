// トップページの動き。試作C第二版の script から、いまのトップで使うものだけを移した。
// 暦（大正の年と二十四節気）、和時計の針と刻、オープニング、ポスターの奥行き、組子の光、章の針、動きを減らすボタン。

const root = document.documentElement;
const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
const motionOK = () => !mq.matches && root.getAttribute("data-motion") !== "reduce";
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);

function store(key: string, val?: string | null): string | null {
  try {
    if (val === undefined) return localStorage.getItem(key);
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, val);
  } catch {
    /* 保存できない環境では覚えないだけ */
  }
  return null;
}

/* ---- 数字を漢数字に ---- */
const KD = "〇一二三四五六七八九";
function kanjiNum(n: number): string {
  if (n === 0) return "〇";
  let s = "";
  for (const [u, c] of [[1000, "千"], [100, "百"], [10, "十"]] as const) {
    const q = Math.floor(n / u);
    if (q) {
      s += (q > 1 ? KD.charAt(q) : "") + c;
      n %= u;
    }
  }
  if (n) s += KD.charAt(n);
  return s;
}

/* ---- 暦：大正の年と二十四節気 ---- */
const SEKKI: [number, number, string, string, string][] = [
  [1, 5, "小寒", "臙脂", "#9F353A"], [1, 20, "大寒", "藍", "#0D5661"], [2, 4, "立春", "紅梅", "#E16B8C"], [2, 19, "雨水", "鶯", "#928C36"],
  [3, 5, "啓蟄", "若草", "#C3D825"], [3, 20, "春分", "桜", "#FEDFE1"], [4, 4, "清明", "若竹", "#68BE8D"], [4, 20, "穀雨", "藤", "#8B81C3"],
  [5, 5, "立夏", "杜若", "#3E62AD"], [5, 21, "小満", "萌黄", "#7BA23F"], [6, 5, "芒種", "露草", "#2EA9DF"], [6, 21, "夏至", "水浅葱", "#6699A1"],
  [7, 7, "小暑", "縹", "#0089A7"], [7, 22, "大暑", "山吹", "#FFB11B"], [8, 7, "立秋", "女郎花", "#F2F2B0"], [8, 23, "処暑", "桔梗", "#6A4C9C"],
  [9, 7, "白露", "白藍", "#C1E4E9"], [9, 23, "秋分", "竜胆", "#9079AD"], [10, 8, "寒露", "朽葉", "#917347"], [10, 23, "霜降", "唐紅", "#D7003A"],
  [11, 7, "立冬", "銀鼠", "#91989F"], [11, 22, "小雪", "白鼠", "#BDC0BA"], [12, 7, "大雪", "白練", "#FCFAF2"], [12, 22, "冬至", "柑子", "#FFC408"],
];
(function almanac() {
  const d = new Date();
  const y = d.getFullYear();
  const mo = d.getMonth() + 1;
  const da = d.getDate();
  let cur = SEKKI[SEKKI.length - 1];
  for (const s of SEKKI) if (mo > s[0] || (mo === s[0] && da >= s[1])) cur = s;
  if (mo === 1 && da < 5) cur = SEKKI[SEKKI.length - 1];
  root.style.setProperty("--sekki", cur[4]);
  $("#taisho")!.textContent = `大正${kanjiNum(y - 1911)}年${kanjiNum(mo)}月${kanjiNum(da)}日`;
  $("#sekki-name")!.textContent = cur[2];
  $("#sekki-color")!.textContent = cur[3];
  $("#almanac")!.hidden = false;
})();

/* ---- 和時計：針はいまの時刻、刻は十二支 ---- */
const ETO = "子丑寅卯辰巳午未申酉戌亥";
const hand = $<SVGGElement>("#hand")!;
const etoLabels = Array.from(document.querySelectorAll<SVGTextElement>(".eto text"));
const ura = $("#ura")!;
const uraLink = $("#ura-link")!;
let handDeg = 0;
function setKoku() {
  const d = new Date();
  const h = d.getHours() + d.getMinutes() / 60;
  const idx = Math.round(h / 2) % 12;
  handDeg = h * 15;
  hand.style.transform = `rotate(${handDeg.toFixed(2)}deg)`;
  etoLabels.forEach((el, j) => el.classList.toggle("now", j === idx));
  $("#koku")!.textContent = `${ETO.charAt(idx)}の刻`;
  $("#koku-range")!.textContent = `${(idx * 2 + 23) % 24}時〜${(idx * 2 + 1) % 24}時`;
  // 丑の刻（午前1時〜3時）と、#ura・#ushimitsu で開いたときだけ、裏の頁が開く
  const open = idx === 1 || location.hash === "#ushimitsu" || location.hash === "#ura";
  uraLink.hidden = !open;
  ura.hidden = !open;
}
setKoku();
$("#dial-cap")!.hidden = false;
setInterval(setKoku, 60000);

/* ---- オープニング：針の逆回転。タップ・キー・スクロールですぐ終わる ---- */
if (root.classList.contains("intro")) {
  let spin: Animation | null = null;
  if (hand.animate && motionOK()) {
    spin = hand.animate(
      [{ transform: `rotate(${handDeg + 720}deg)` }, { transform: `rotate(${handDeg}deg)` }],
      { duration: 1700, delay: 250, easing: "cubic-bezier(.19,1,.22,1)", fill: "backwards" },
    );
  }
  const evs = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
  const endIntro = () => {
    root.classList.remove("intro");
    try {
      spin?.finish();
    } catch {
      /* 終わっていれば何もしない */
    }
    evs.forEach((e) => window.removeEventListener(e, endIntro));
  };
  evs.forEach((e) => window.addEventListener(e, endIntro, { passive: true }));
  setTimeout(endIntro, 2200);
}

/* ---- ポスターの奥行き（マウスのときだけ） ---- */
const poster = $(".poster")!;
let px = 0, py = 0, tx = 0, ty = 0, praf = 0;
function ptick() {
  if (!motionOK()) tx = ty = 0;
  px += (tx - px) * 0.08;
  py += (ty - py) * 0.08;
  poster.style.setProperty("--px", px.toFixed(3));
  poster.style.setProperty("--py", py.toFixed(3));
  praf = Math.abs(tx - px) > 0.002 || Math.abs(ty - py) > 0.002 ? requestAnimationFrame(ptick) : 0;
}
if (window.matchMedia("(pointer: fine)").matches) {
  poster.addEventListener("pointermove", (e) => {
    const r = poster.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (!praf) praf = requestAnimationFrame(ptick);
  });
  poster.addEventListener("pointerleave", () => {
    tx = ty = 0;
    if (!praf) praf = requestAnimationFrame(ptick);
  });
}

/* ---- 組子（麻の葉）：格子は一度だけ描き、光は一本ずつ transform で送る ---- */
function Lattice(box: HTMLElement) {
  const canvas = box.querySelector("canvas")!;
  const ctx = canvas.getContext("2d")!;
  const S = 64;
  const HH = (S * Math.sqrt(3)) / 2;
  const DIRS = [0, 60, 120, 180, 240, 300];
  let W = 0, H = 0;
  let visible = true;
  const sparks: { el: HTMLElement; anim: Animation | null }[] = [];

  function drawBase() {
    const r = box.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width;
    H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const rows = Math.ceil(H / HH) + 1;
    const cols = Math.ceil(W / S) + 2;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgb(237 227 207 / 0.07)";
    ctx.beginPath();
    for (let j = 0; j <= rows; j++)
      for (let i = -1; i <= cols; i++) {
        const x = i * S + (j % 2 ? S / 2 : 0), y = j * HH;
        ctx.moveTo(x, y); ctx.lineTo(x + S, y);
        ctx.moveTo(x, y); ctx.lineTo(x + S / 2, y + HH);
        ctx.moveTo(x, y); ctx.lineTo(x - S / 2, y + HH);
      }
    ctx.stroke();
    ctx.strokeStyle = "rgb(237 227 207 / 0.045)";
    ctx.beginPath();
    for (let j = 0; j < rows; j++)
      for (let i = -1; i <= cols; i++) {
        const x = i * S + (j % 2 ? S / 2 : 0), y = j * HH;
        let gx = x + S / 2, gy = y + HH / 3;
        ctx.moveTo(x, y); ctx.lineTo(gx, gy); ctx.moveTo(x + S, y); ctx.lineTo(gx, gy); ctx.moveTo(x + S / 2, y + HH); ctx.lineTo(gx, gy);
        gx = x; gy = y + (2 * HH) / 3;
        ctx.moveTo(x, y); ctx.lineTo(gx, gy); ctx.moveTo(x - S / 2, y + HH); ctx.lineTo(gx, gy); ctx.moveTo(x + S / 2, y + HH); ctx.lineTo(gx, gy);
      }
    ctx.stroke();
  }

  // 格子の交点から、六方向のどれかへ 2〜6 目だけ光が走る
  function launch(s: { el: HTMLElement; anim: Animation | null }, first: boolean) {
    if (!motionOK() || !W) return;
    const j = Math.floor(Math.random() * Math.ceil(H / HH));
    const i = Math.floor(Math.random() * Math.ceil(W / S));
    const x = i * S + (j % 2 ? S / 2 : 0), y = j * HH;
    const deg = DIRS[Math.floor(Math.random() * 6)];
    const rad = (deg * Math.PI) / 180;
    const max = S * (2 + Math.floor(Math.random() * 5));
    const v = 50 + Math.random() * 70;
    const run = max - 38;
    const fade = Math.min(0.3, 30 / max);
    const at = (d: number) => `translate(${(x + Math.cos(rad) * d).toFixed(1)}px, ${(y + Math.sin(rad) * d).toFixed(1)}px) rotate(${deg}deg)`;
    s.anim = s.el.animate(
      [
        { transform: at(0), opacity: 0 },
        { transform: at(run * fade), opacity: 1, offset: fade },
        { transform: at(run * (1 - fade)), opacity: 1, offset: 1 - fade },
        { transform: at(run), opacity: 0 },
      ],
      { duration: (max / v) * 1000, delay: (first ? Math.random() * 3 : Math.random() * 1.5) * 1000, easing: "linear" },
    );
    s.anim.onfinish = () => launch(s, false);
    if (!visible || document.hidden) s.anim.pause();
  }

  function setCount() {
    const n = W < 700 ? 6 : 11;
    while (sparks.length < n) {
      const el = document.createElement("span");
      el.className = "spark";
      box.appendChild(el);
      sparks.push({ el, anim: null });
    }
    while (sparks.length > n) {
      const s = sparks.pop()!;
      s.anim?.cancel();
      s.el.remove();
    }
  }

  function refresh() {
    const on = motionOK();
    sparks.forEach((s) => {
      if (!on) {
        if (s.anim) { s.anim.onfinish = null; s.anim.cancel(); s.anim = null; }
        return;
      }
      if (!s.anim) launch(s, true);
      else if (visible && !document.hidden) s.anim.play();
      else s.anim.pause();
    });
  }

  let lastW = 0;
  new ResizeObserver(() => {
    drawBase();
    if (Math.abs(W - lastW) > 40) {
      lastW = W;
      sparks.forEach((s) => { if (s.anim) { s.anim.onfinish = null; s.anim.cancel(); s.anim = null; } });
      setCount();
    }
    refresh();
  }).observe(box);
  new IntersectionObserver((es) => {
    visible = es[0].isIntersecting;
    refresh();
  }).observe(box);
  return { refresh };
}
const lattice = Lattice($(".lattice")!);
document.addEventListener("visibilitychange", () => lattice.refresh());

/* ---- 章の針：文字盤の刻か目次の章に触れると、針がその刻を指す ---- */
const ptr = $<SVGGElement>("#ptr")!;
const marks = Array.from(document.querySelectorAll<SVGAElement>(".ch-mark"));
const rows = Array.from(document.querySelectorAll<HTMLElement>(".toc li"));
const ANG: Record<string, number> = {};
marks.forEach((a) => (ANG[a.dataset.sec!] = Number(a.dataset.deg)));
let ptrDeg = 0;
function point(id: string | null) {
  const target = id ? ANG[id] ?? 0 : 0;
  const delta = ((((target - (ptrDeg % 360)) % 360) + 540) % 360) - 180;
  ptrDeg += delta;
  ptr.style.transform = `rotate(${ptrDeg}deg)`;
  marks.forEach((a) => (a.dataset.sec === id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  rows.forEach((li) => li.classList.toggle("is-on", li.dataset.sec === id));
}
for (const el of [...marks, ...rows]) {
  const id = (el as HTMLElement).dataset.sec!;
  el.addEventListener("pointerenter", () => point(id));
  el.addEventListener("pointerleave", () => point(null));
  el.addEventListener("focus", () => point(id));
  el.addEventListener("blur", () => point(null));
}
marks.forEach((a) => a.addEventListener("click", () => point(a.dataset.sec!)));

/* ---- 動きを減らす ---- */
const mt = $<HTMLButtonElement>("#motion-toggle")!;
function syncMotion() {
  const reduced = !motionOK();
  mt.setAttribute("aria-pressed", String(reduced));
  mt.disabled = mq.matches;
  mt.textContent = mq.matches ? "端末の設定で動きを減らしています" : reduced ? "動きを戻す" : "動きを減らす";
  lattice.refresh();
}
mt.addEventListener("click", () => {
  if (root.getAttribute("data-motion") === "reduce") {
    root.removeAttribute("data-motion");
    store("tolpaz-motion", null);
  } else {
    root.setAttribute("data-motion", "reduce");
    store("tolpaz-motion", "reduce");
  }
  syncMotion();
});
mq.addEventListener?.("change", syncMotion);
syncMotion();

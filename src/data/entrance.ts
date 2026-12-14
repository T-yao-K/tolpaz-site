// トップページに出す中身。文と事実はここだけを直せばよい。
// いまのトップ（ポートフォリオの整備中）が使うのは profile・notice・pending・chapters・ticker・contacts。
// 「これまで」（/works/）の事実は works.ts にある。
// puppet と works は前の入口で使っていたもので、トップには出していない。中身を戻すときの材料として残してある。
// 実績の事実は vault の site/実績一覧.md、Make with Puppet の文は本人の「一般向けの展示説明」から取っている。

export const profile = {
  name: "ToLpaz",
  realName: "Toya Okabe",
  title: "XRエンジニア ／ 異世界クリエイター",
  lead: "XR のゲームや VRChat のワールドをつくっています。",
};

// 最初の画面と號外に出す一文
export const notice = "現在ポートフォリオサイト整備中です！";
export const pending = "準備中";

// 章。href のある章は目次からその頁へ行ける。ない章は見出しと「準備中」だけを出す。
// 和時計の文字盤の下側に、この順で刻として並ぶ（角度は 120°から 30°ずつ）
export interface Chapter {
  id: string;
  no: string;
  name: string;
  /** できあがった章の頁 */
  href?: string;
}
export const chapters: Chapter[] = [
  { id: "world", no: "壱", name: "異世界" },
  { id: "works", no: "弐", name: "これまで", href: "/works/" },
  { id: "diary", no: "参", name: "日報", href: "/diary/" },
  { id: "writing", no: "肆", name: "発信" },
  { id: "contact", no: "伍", name: "ご依頼" },
];

// 號外（流れる帯）に流す文
export const ticker = [notice];

export const contacts = [
  { label: "X", value: "@T_yao_K", url: "https://x.com/T_yao_K" },
  { label: "GitHub", value: "T-yao-K", url: "https://github.com/T-yao-K" },
];

export const puppet = {
  eyebrow: "XR Kaigi 2026 展示作品",
  name: "Make with Puppet",
  lead: "指で人形を操り、視聴者を沸かせる番組をつくろう！",
  text: "『Make with Puppet』は、ハンドトラッキングのXRゲームです。指の曲げ伸ばしで人形を動かし、制限時間内にお題のポーズを決めて桃太郎の劇を演じます。思い通りに動かないもどかしさと、ポーズが決まった瞬間の達成感が魅力。プレイは番組風の映像で流れ、観客も一緒に楽しめます。BitSummit Game Jam 2026 XR部門賞ほか2賞受賞。",
  facts: [
    { label: "制作", value: ["くろす放送局", "ToLpaz、", "もふるね、", "としめ、", "へのへのん"] },
    { label: "受賞", value: ["BitSummit Game Jam 2026", "XR部門賞、", "審査員賞2つ"] },
    { label: "展示", value: ["XR Kaigi 2026", "若手クリエイターエリア", "ブース 4-16"] },
  ],
  links: [
    { label: "プレイ動画", site: "YouTube", url: "https://youtu.be/etUX0XlhGTo" },
    { label: "受賞の報告", site: "note", url: "https://note.com/tolpaz/n/n9a69a4dd6264" },
  ],
};

export interface Work {
  period: string;
  name: string;
  kind: string;
  text: string;
  link?: { label: string; url: string };
}

// 並びは、活動が新しい順（続いているものが先）
export const works: Work[] = [
  {
    period: "2024.11 –",
    name: "山口VRサークル FUGU",
    kind: "立ち上げ・代表",
    text: "山口県内各地でのイベント、大阪・関西万博での展示、県の教育委員会との共催。2026年8月に後輩へ引き継いだ。",
    link: { label: "FUGU のサイト", url: "https://yamaguchi-vr-fugu.vercel.app/" },
  },
  {
    period: "2025.01 – 2026.08",
    name: "スキャンソン",
    kind: "イベント ／ 企画・主催",
    text: "街を3Dスキャンして遊ぶイベント。宇部・下関・山口・岩国・長門・萩・門司港で10回ほど開いた。",
    link: { label: "note", url: "https://note.com/tolpaz/n/n821a04adcf62" },
  },
  {
    period: "2025.08",
    name: "Sketch Knights",
    kind: "VRゲーム ／ チームリーダー、プランニング、エフェクト",
    text: "Iwaken Lab. 開発合宿2025 で制作。ゲスト賞。TOKYO GAME SHOW 2025 と XR Kaigi 2025 で展示した。",
    link: { label: "受賞の報告", url: "https://x.com/T_yao_K/status/1954620369513615672" },
  },
  {
    period: "2025.08",
    name: "PNG6 -祈-",
    kind: "VRChat ワールド ／ Unity エンジニアリング、パーティクル演出",
    text: "PNGミュージアムのワールド班として制作に加わった。",
    link: { label: "公開のお知らせ", url: "https://x.com/T_yao_K/status/1959251304494035162" },
  },
  {
    period: "2025.07",
    name: "大阪・関西万博の VR 展示",
    kind: "展示 ／ FUGU として制作・展示",
    text: "デジタル学園祭で2日間展示した。体験者は90名以上。",
    link: { label: "展示レポート", url: "https://note.com/y_vr_fugu/n/nff3212f9f56f" },
  },
];

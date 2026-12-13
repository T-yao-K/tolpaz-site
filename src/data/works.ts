// 「これまで」（/works/）に出す事実。頁はここを読むだけなので、足すときも直すときもここだけを触る。
// 元にしたもの：GitHub プロフィールの README と、vault の site/実績一覧.md。
// note の公開日は vault の outbound/writing/ のファイル名、XR Kaigi 2026 の展示日は XRKaigi2026 の 状況.md から取った。
// 分からない役割と日付は書いていない。日付が分からない行は年だけ（"2026"）にしてある。

export const kinds = ["制作", "展示", "受賞・選出", "運営", "登壇", "研究", "執筆", "学び"] as const;
export type Kind = (typeof kinds)[number];

export interface Link {
  label: string;
  url: string;
}

export interface Affiliation {
  /** 表示する期間。続いているものは終わりを書かない */
  period: string;
  name: string;
  role: string;
  url?: string;
}

export interface Entry {
  /** "2026-12-01"、月までなら "2026-09"、年しか分からなければ "2026" */
  date: string;
  text: string;
  kinds: Kind[];
  links?: Link[];
}

export interface Year {
  year: number;
  /** 新しい順。日付が月まで・年だけの行は、README の並びに合わせて置いてある */
  entries: Entry[];
}

export const affiliations: Affiliation[] = [
  { period: "2025.04 –", name: "山口大学大学院", role: "修士課程" },
  {
    period: "2024.07 –",
    name: "Code for Yamaguchi",
    role: "コアメンバー",
    url: "https://codeforyamaguchi.org/",
  },
  {
    period: "2024.08 –",
    name: "Iwaken Lab.",
    role: "夏メン（2024.08 – 09）、メンバー（2024.10 –）",
    url: "https://www.iwakenlab.jp/",
  },
  {
    period: "2024.11 –",
    name: "山口VRサークル FUGU",
    role: "立ち上げ・代表（2026.08 まで）。運営、プロジェクトマネジメント、エンジニア",
    url: "https://yamaguchi-vr-fugu.vercel.app/",
  },
  {
    period: "2024.12 – 2026.01",
    name: "株式会社 forgers",
    role: "インターン。Unity・Web フロントエンド",
    url: "https://forgers.co.jp/",
  },
  {
    period: "2025.01 –",
    name: "PNGミュージアム",
    role: "ワールド班",
    url: "https://sites.google.com/view/pngmuseum",
  },
  {
    period: "2026.02 –",
    name: "MyDearest 株式会社",
    role: "インターン。Unity エンジニア",
    url: "https://mydearestvr.com/",
  },
];

const NOTE = "note に記事を公開";

export const timeline: Year[] = [
  {
    year: 2026,
    entries: [
      {
        date: "2026-12-01",
        text: "XR Kaigi 2026 の若手クリエイターエリアで「Make with Puppet」を展示",
        kinds: ["展示"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/2127071500377424101" }],
      },
      {
        date: "2026-10-25",
        text: NOTE,
        kinds: ["執筆"],
        links: [
          {
            label: "「結局ぜんぶ自分でやっている」リーダーへ。方向性を決めて任せる考え方",
            url: "https://note.com/tolpaz/n/ne5af15a22b6d",
          },
        ],
      },
      {
        date: "2026-09",
        text: "日本バーチャルリアリティ学会大会（富山）で発表「没入型VRによる歴史教育の効果検証」",
        kinds: ["研究"],
      },
      {
        date: "2026-08",
        text: "FUGU の運営を後輩へ引き継ぎ。新しい運営に向けて、コミュニティとイベントの運営の勉強会を開いた（講師）",
        kinds: ["運営"],
      },
      {
        date: "2026-08-29",
        text: "UniMagic 8期を修了。修了制作としてパーティクルライブを制作",
        kinds: ["学び", "制作"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/2093714383650299945" }],
      },
      {
        date: "2026-08",
        text: "VR ゲーム「BLACK HOLE MASTER」がリリース。MyDearest 株式会社で、Unity エンジニアとして開発に参加",
        kinds: ["制作"],
        links: [
          {
            label: "Meta Quest ストア",
            url: "https://www.meta.com/ja-jp/experiences/black-hole-master/2418095445268281/",
          },
        ],
      },
      {
        date: "2026-08-23",
        text: "FUGU × Code for Yamaguchi「3Dスキャン＆VR体験イベント」を宇部市ときわ公園で開催。企画・全体統括",
        kinds: ["運営"],
        links: [
          { label: "告知", url: "https://x.com/Y_vr_FUGU/status/2084232825684050037" },
          { label: "開催報告", url: "https://x.com/T_yao_K/status/2091456355974750614" },
        ],
      },
      {
        date: "2026-08-12",
        text: NOTE,
        kinds: ["執筆"],
        links: [
          {
            label: "スキャンソンとは何か？ ｜ サークルで2年間続けてきた「街を3Dスキャンして遊ぶ」イベントの話",
            url: "https://note.com/tolpaz/n/n821a04adcf62",
          },
        ],
      },
      {
        date: "2026-07-11",
        text: "MIRAI CREATOR'Z 2026 に選出（個人・暮らし部門 NEXT100）",
        kinds: ["受賞・選出"],
        links: [
          { label: "掲載ページ", url: "https://mirai-creatorz.com/members/tolpaz" },
          { label: "X", url: "https://x.com/T_yao_K/status/2075956449935851957" },
          { label: "PR TIMES", url: "https://prtimes.jp/main/html/rd/p/000000006.000155638.html" },
        ],
      },
      {
        date: "2026-07-05",
        text: "Iwaken Lab. 5周年記念イベントで「Make with Puppet」を展示",
        kinds: ["展示"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/2074303810978332834" }],
      },
      {
        date: "2026-06-28",
        text: "スキャンソン in 門司港・下関。これまでで最も多い人数で開催",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/2071164737963069862" }],
      },
      {
        date: "2026-05-24",
        text: "BitSummit Game Jam 2026 で XR ゲーム「Make with Puppet」を制作。XR部門賞と審査員賞2つ",
        kinds: ["制作", "受賞・選出"],
        links: [
          { label: "X", url: "https://x.com/T_yao_K/status/2058428158760849874" },
          { label: "note", url: "https://note.com/tolpaz/n/n9a69a4dd6264" },
        ],
      },
      {
        date: "2026-05-16",
        text: "FUGU で VR 体験会を主催（山口大学 吉田キャンパス）",
        kinds: ["運営"],
        links: [
          { label: "記録1", url: "https://energetic-case-c23.notion.site/VR-35c1df40b1ae80a1af83c103c79a9ec2" },
          { label: "記録2", url: "https://energetic-case-c23.notion.site/VR-3631df40b1ae80d8a192e3338a0933ba" },
          { label: "告知ページ", url: "https://energetic-case-c23.notion.site/VR-in-34e1df40b1ae80b6968ed91eddd57a11" },
        ],
      },
      {
        date: "2026",
        text: "FUGU 卒業式",
        kinds: ["運営"],
        links: [
          { label: "記録", url: "https://energetic-case-c23.notion.site/FUGU-2026-3321df40b1ae80df8809f0aa706ae570" },
        ],
      },
      {
        date: "2026-03-14",
        text: "Iwaken Lab. 大LT祭の実行委員長。53名が登壇するオンラインイベントを統括",
        kinds: ["運営"],
        links: [
          { label: "X", url: "https://x.com/T_yao_K/status/2032736576858693772" },
          { label: "イワケンさんの X", url: "https://x.com/iwaken71/status/2033052457828495822" },
        ],
      },
      { date: "2026-02-07", text: "修士論文の中間報告", kinds: ["研究"] },
      {
        date: "2026",
        text: "スキャンソン in 萩",
        kinds: ["運営"],
        links: [
          { label: "記録", url: "https://energetic-case-c23.notion.site/in-3101df40b1ae80fe86ecf55db13817e8" },
        ],
      },
      {
        date: "2026-01-10",
        text: "FUGU のプログラミング勉強会で講師",
        kinds: ["運営", "登壇"],
        links: [
          { label: "X", url: "https://x.com/Y_vr_FUGU/status/2009997874202062972" },
          { label: "記録", url: "https://energetic-case-c23.notion.site/2e41df40b1ae80ffbfb0ec59bd3d08cf" },
        ],
      },
      {
        date: "2026-01-05",
        text: NOTE,
        kinds: ["執筆"],
        links: [{ label: "2025年の振り返りと2026年の抱負", url: "https://note.com/tolpaz/n/n463ea4fd167e" }],
      },
    ],
  },
  {
    year: 2025,
    entries: [
      {
        date: "2025-12-03",
        text: NOTE,
        kinds: ["執筆"],
        links: [
          { label: "自己紹介：『異世界クリエイター』として生きる", url: "https://note.com/tolpaz/n/n25acd789c557" },
        ],
      },
      {
        date: "2025-12-03",
        text: "XR Kaigi 2025 で登壇",
        kinds: ["登壇"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1996093730571649082" }],
      },
      {
        date: "2025-12-02",
        text: "XR Kaigi 2025 で「Sketch Knights」を展示",
        kinds: ["展示"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1995788548054868198" }],
      },
      {
        date: "2025-11-15",
        text: "FUGU × Kait-VR 交流会",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/KaitVR_info/status/1989719601089765654" }],
      },
      {
        date: "2025-11-04",
        text: "ICCAS 2025（韓国）で英語発表「Proposal and Evaluation of Immersive History Education through VR Visual Novels」",
        kinds: ["研究"],
      },
      {
        date: "2025-11-02",
        text: "FUGU × Iwaken Lab. コラボ近況報告会。FUGU が Iwaken Lab. のオフィシャルパートナーに",
        kinds: ["運営"],
        links: [
          { label: "X", url: "https://x.com/Y_vr_FUGU/status/1984828777558655438" },
          { label: "note", url: "https://note.com/iwakenlab/n/nb19b3a322cd8" },
        ],
      },
      {
        date: "2025-10-05",
        text: "Space Apps Challenge Ube 2025 の運営",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1974790391632421263" }],
      },
      {
        date: "2025-10-04",
        text: "スキャンソン in 宇部高校。県教育委員会と共催",
        kinds: ["運営"],
        links: [
          { label: "X", url: "https://x.com/Y_vr_FUGU/status/1974421998093890028" },
          { label: "記録", url: "https://energetic-case-c23.notion.site/FUGU-in-2981df40b1ae809eaa97d3ce2b66c69b" },
        ],
      },
      {
        date: "2025-09-28",
        text: "TOKYO GAME SHOW 2025 で「Sketch Knights」を展示",
        kinds: ["展示"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1972210169506680984" }],
      },
      {
        date: "2025-09-22",
        text: "3Dスキャン&メタバース研究会で登壇",
        kinds: ["登壇"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1969996563222237581" }],
      },
      {
        date: "2025-09-15",
        text: "スキャンソン in 長門市",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/Y_vr_FUGU/status/1967577781438754849" }],
      },
      {
        date: "2025-09-15",
        text: "PNG ハッカソンを主催・運営",
        kinds: ["運営"],
        links: [
          { label: "note", url: "https://note.com/png_official/n/n050587007f1e" },
          { label: "集合写真", url: "https://x.com/png_museum_vrc/status/1967425263106744750" },
        ],
      },
      {
        date: "2025-09-07",
        text: "FUGU デザイン勉強会",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/Y_vr_FUGU/status/1964613917151527248" }],
      },
      {
        date: "2025-09-05",
        text: "FUGU Git 勉強会",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/Y_vr_FUGU/status/1963998232251339039" }],
      },
      {
        date: "2025-08-23",
        text: "VRChat ワールド「PNG6 -祈-」を制作。PNGミュージアムのワールド班で、Unity エンジニアリングとパーティクル演出を担当",
        kinds: ["制作"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1959251304494035162" }],
      },
      {
        date: "2025-08-10",
        text: "Iwaken Lab. 開発合宿2025 で VR ゲーム「Sketch Knights」を制作（チームリーダー、プランニング、エフェクト）。Iwaken Lab.展で展示し、ゲスト賞",
        kinds: ["制作", "展示", "受賞・選出"],
        links: [
          { label: "X", url: "https://x.com/T_yao_K/status/1954620369513615672" },
          { label: "動作動画", url: "https://x.com/mofurune_k/status/1957093824460914815" },
          { label: "合宿の note", url: "https://note.com/iwaken71/n/n89abd679c5c4" },
        ],
      },
      {
        date: "2025-07-20",
        text: "大阪・関西万博のデジタル学園祭で、FUGU として VR コンテンツを制作・展示。2日間で体験者90名以上",
        kinds: ["制作", "展示"],
        links: [
          { label: "展示レポート", url: "https://note.com/y_vr_fugu/n/nff3212f9f56f" },
          { label: "note", url: "https://note.com/tolpaz/n/n1c757d6d0479" },
        ],
      },
      {
        date: "2025-07-15",
        text: "FUGU × OUCC 交流会（VRChat）",
        kinds: ["運営"],
        links: [
          { label: "記録", url: "https://energetic-case-c23.notion.site/FUGU-OUCC-2381df40b1ae8079a8c6d33925ae9ef8" },
        ],
      },
      {
        date: "2025-06-25",
        text: "FUGU 総会（VRChat）",
        kinds: ["運営"],
        links: [
          { label: "記録", url: "https://energetic-case-c23.notion.site/FUGU-2381df40b1ae80aab317c63387e4d0f2" },
        ],
      },
      {
        date: "2025-06-21",
        text: "スキャンソン in 岩国市",
        kinds: ["運営"],
        links: [
          { label: "X", url: "https://x.com/Y_vr_FUGU/status/1936421589131923719" },
          { label: "記録", url: "https://energetic-case-c23.notion.site/FUGU-in-21a1df40b1ae8043a5c8e0291d7f5a79" },
        ],
      },
      {
        date: "2025-05-10",
        text: "FUGU で VR 体験会を主催",
        kinds: ["運営"],
        links: [
          { label: "X", url: "https://x.com/T_yao_K/status/1921128144313909315" },
          { label: "イベントページ", url: "https://energetic-case-c23.notion.site/VR-in-1de1df40b1ae808b9e73e71c93bd1732" },
        ],
      },
      {
        date: "2025",
        text: "Iwaken Lab AWARDS 2024 SECOND HALF でグッドスタート賞",
        kinds: ["受賞・選出"],
      },
      {
        date: "2025-04-27",
        text: "スキャンソン in 山口市",
        kinds: ["運営"],
        links: [
          { label: "X", url: "https://x.com/Y_vr_FUGU/status/1916496352483459186" },
          { label: "記録", url: "https://energetic-case-c23.notion.site/FUGU-in-1e61df40b1ae80929af3d402d3775b40" },
        ],
      },
      { date: "2025-04-20", text: "Iwaken Lab. 説明会でメンバー代表として LT", kinds: ["登壇"] },
      {
        date: "2025-04-17",
        text: "「#せいかつのじかん」第1回 文房具特集で登壇（cluster）",
        kinds: ["登壇"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1912799098836508910" }],
      },
      {
        date: "2025-03-30",
        text: "スキャンソン in 宇部市ときわ公園。宇部市と連携、彫刻がテーマ",
        kinds: ["運営"],
        links: [
          { label: "開催レポート", url: "https://note.com/y_vr_fugu/n/nd43b3ca508e2" },
          { label: "note", url: "https://note.com/tolpaz/n/na3826b85489c" },
        ],
      },
      { date: "2025-03", text: "卒業論文を提出し、学部を卒業", kinds: ["研究"] },
      {
        date: "2025-03-16",
        text: "NUMA祭で登壇",
        kinds: ["登壇"],
        links: [{ label: "X", url: "https://x.com/A919515/status/1901232686989209904" }],
      },
      {
        date: "2025-03-15",
        text: "Iwaken Lab. 大LT祭で登壇",
        kinds: ["登壇"],
        links: [{ label: "動画", url: "https://youtu.be/i6Mg7kHtbyo?t=975" }],
      },
      {
        date: "2025-03-14",
        text: "デジテックLT 5th で登壇・司会",
        kinds: ["登壇"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1900596725284528481" }],
      },
      {
        date: "2025-03-12",
        text: "FUGU の公式サイトを制作",
        kinds: ["制作"],
        links: [
          { label: "サイト", url: "https://yamaguchi-vr-fugu.vercel.app/" },
          { label: "GitHub", url: "https://github.com/yamaguchi-FUGU/FUGU_HP" },
        ],
      },
      {
        date: "2025-02-22",
        text: "Iwaken Lab. × エンジニア集会 コラボLT会で登壇",
        kinds: ["登壇"],
        links: [{ label: "X", url: "https://x.com/T_yao_K/status/1893332281932018097" }],
      },
      {
        date: "2025-02-16",
        text: "スキャンソン in 下関市",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/Y_vr_FUGU/status/1890953694943809965" }],
      },
      {
        date: "2025-01-19",
        text: "FUGU で、街を3Dスキャンして遊ぶイベント「スキャンソン」を初めて開催（宇部市ときわ公園）",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/Y_vr_FUGU/status/1880837984708329500" }],
      },
      {
        date: "2025-01-01",
        text: NOTE,
        kinds: ["執筆"],
        links: [{ label: "2025年の抱負", url: "https://note.com/tolpaz/n/nfacd23cb60ad" }],
      },
    ],
  },
  {
    year: 2024,
    entries: [
      {
        date: "2024-12-30",
        text: NOTE,
        kinds: ["執筆"],
        links: [
          {
            label: "VRChatのアバターをVRM化してVtuberになってみる(2024年12月)",
            url: "https://note.com/tolpaz/n/nb6ba55b25506",
          },
        ],
      },
      {
        date: "2024-12-16",
        text: "高校生向けの 3Dスキャン・VR 体験会を開催（EN-biz）",
        kinds: ["運営"],
        links: [{ label: "X", url: "https://x.com/enbiz_ube/status/1868571953587687698" }],
      },
      {
        date: "2024-11",
        text: "山口VRサークル FUGU（Fulldive Universal Gateway Unit）を立ち上げ",
        kinds: ["運営"],
        links: [
          { label: "X", url: "https://x.com/Y_vr_FUGU" },
          { label: "note", url: "https://note.com/tolpaz/n/nca2ff75c6f78" },
        ],
      },
      {
        date: "2024-10-25",
        text: "YCAM Interlab Camp vol.5「ホモ・コーデンス」に参加し、「地球ではない世界の世界地図」を制作",
        kinds: ["制作"],
        links: [{ label: "note", url: "https://note.com/tolpaz/n/n986583536532" }],
      },
      {
        date: "2024-10-05",
        text: "Space Apps Challenge Ube 2024。運営をしつつ開発でも参加し、Chrome 拡張「Space Browsing」を制作。People's Choice 賞",
        kinds: ["制作", "受賞・選出"],
        links: [
          {
            label: "プロジェクト",
            url: "https://www.spaceappschallenge.org/nasa-space-apps-2024/find-a-team/space-browsing/?tab=project",
          },
          { label: "学科の記事", url: "http://www.csse.yamaguchi-u.ac.jp/2024/10/20241009.html" },
          { label: "GitHub", url: "https://github.com/T-yao-K/NASA-space-apps-teamb" },
        ],
      },
      {
        date: "2024-09-22",
        text: "Iwaken Lab. 開発合宿2024 に参加。ちょまど賞",
        kinds: ["制作", "受賞・選出"],
        links: [{ label: "合宿の note", url: "https://note.com/iwaken71/n/n45e1b5b0dd87" }],
      },
      {
        date: "2024-09-08",
        text: "PNGミュージアム × エンジニア集会 コラボハッカソンで、VRChat 用の災害警報アバターシステムを制作",
        kinds: ["制作"],
        links: [{ label: "note", url: "https://note.com/tolpaz/n/n67b4062c3b05" }],
      },
      {
        date: "2024",
        text: "Web アプリを個人制作",
        kinds: ["制作"],
        links: [{ label: "GitHub", url: "https://github.com/T-yao-K/Webapp" }],
      },
      {
        date: "2024",
        text: "授業「創成デザイン工学特論及び演習」で LINE bot を制作。投票賞",
        kinds: ["制作", "受賞・選出"],
        links: [{ label: "GitHub", url: "https://github.com/HUTOSHI-souseidesign/Support_Camper" }],
      },
    ],
  },
];

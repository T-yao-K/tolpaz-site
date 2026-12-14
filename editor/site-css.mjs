// サイトの見た目を借りる。プレビューは src/styles/diary.css をそのまま使い、
// 色と書体は site.css の @theme と :root、portfolio.css の :root から抜き出す
// （写しを持たないので、サイトの色を変えればエディタも変わる。ネットに置いたものは、置き直したときに変わる）。
// site と portfolio は、それぞれの CSS の中身。
export function siteVars(site, portfolio) {
  const pick = (css, re, wrap = (s) => s) => {
    const m = css.match(re);
    if (!m) console.warn(`サイトの CSS から ${re} を見つけられなかった。エディタの色が抜ける`);
    return m ? wrap(m[0]) : "";
  };
  return [
    pick(site, /@theme\s*\{[^}]*\}/, (s) => s.replace(/@theme/, ":root")),
    pick(site, /^:root\s*\{[^}]*\}/m),
    pick(portfolio, /^:root\s*\{[^}]*\}/m),
    pick(site, /^\.num\s*\{[^}]*\}/m),
    pick(portfolio, /^\.yagasuri\s*\{[^}]*\}/m),
  ].join("\n");
}

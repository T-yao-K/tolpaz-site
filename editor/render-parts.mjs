// プレビューの変換に、エディタが足している二つの部品。
// 手元（render.mjs）でもネット（render-web.mjs）でも、同じものを使う。

export const termHref = (term) => `/diary/t/${encodeURIComponent(term)}/`;

// [[語]] をリンクにする。サイトの側に同じ変換が入ったら、ここは外す
export function remarkTerms() {
  const walk = (node) => {
    if (!node.children || node.type === "link") return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== "text" || !child.value.includes("[[")) {
        walk(child);
        return [child];
      }
      const out = [];
      let last = 0;
      for (const m of child.value.matchAll(/\[\[([^\[\]\n]+)\]\]/g)) {
        const term = m[1].trim();
        if (!term) continue;
        if (m.index > last) out.push({ type: "text", value: child.value.slice(last, m.index) });
        out.push({
          type: "link",
          url: termHref(term),
          data: { hProperties: { className: ["d-term"] } },
          children: [{ type: "text", value: term }],
        });
        last = m.index + m[0].length;
      }
      if (last < child.value.length) out.push({ type: "text", value: child.value.slice(last) });
      return out;
    });
  };
  return (tree) => walk(tree);
}

// 本文の画像は ../../assets/diary/… と書いてある。エディタは /assets/diary/… で出す
export function rehypeLocalImages() {
  const walk = (node) => {
    const src = node.properties?.src;
    if (typeof src === "string" && src.startsWith("../../assets/diary/")) node.properties.src = src.slice("../..".length);
    node.children?.forEach(walk);
  };
  return (tree) => walk(tree);
}

// 段落の中の改行を、そのまま改行（<br>）として出す。
// Markdown の決まりでは段落の中の改行は空白になるが、日報には詩や、一行ずつ区切って書いた文がある。
export function remarkBreaks() {
  const walk = (node) => {
    if (!node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== "text" || !child.value.includes("\n")) {
        walk(child);
        return [child];
      }
      return child.value
        .split("\n")
        .flatMap((value, i) => (i === 0 ? [{ type: "text", value }] : [{ type: "break" }, { type: "text", value }]));
    });
  };
  return (tree) => walk(tree);
}

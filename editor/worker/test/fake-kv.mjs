// 試験のための、偽物の Cloudflare KV。エディタが使う分（get・put・delete・list）だけを、メモリの中で真似る。
export function createFakeKV() {
  const data = new Map(); // 鍵 → { value: Buffer, metadata }
  const kv = {
    data,
    writes: 0, // put と delete の回数（無料枠は一日 1000 回）
    async get(key, type = "text") {
      const e = data.get(key);
      if (!e) return null;
      if (type === "json") return JSON.parse(e.value.toString("utf8"));
      if (type === "arrayBuffer") return e.value.buffer.slice(e.value.byteOffset, e.value.byteOffset + e.value.byteLength);
      return e.value.toString("utf8");
    },
    async put(key, value, options = {}) {
      kv.writes++;
      data.set(key, { value: Buffer.from(typeof value === "string" ? value : new Uint8Array(value.buffer ?? value, value.byteOffset ?? 0, value.byteLength)), metadata: options.metadata ?? null });
    },
    async delete(key) {
      kv.writes++;
      data.delete(key);
    },
    async list({ prefix = "" } = {}) {
      const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name, metadata: data.get(name).metadata }));
      return { keys, list_complete: true };
    },
  };
  return kv;
}

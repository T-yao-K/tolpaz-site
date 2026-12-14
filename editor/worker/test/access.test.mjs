// 入口の鍵（../access.mjs）を確かめる。Access の代わりに、ここで鍵を作って札（JWT）に署名する。
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { allowed } from "../access.mjs";

const mine = await generateKeyPair("RS256");
const other = await generateKeyPair("RS256");
const jwks = { keys: [{ ...(await exportJWK(mine.publicKey)), kid: "k1", alg: "RS256", use: "sig" }] };
const server = http.createServer((req, res) => {
  res.writeHead(req.url === "/cdn-cgi/access/certs" ? 200 : 404, { "content-type": "application/json" });
  res.end(JSON.stringify(jwks));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
test.after(() => server.close());

const team = `http://127.0.0.1:${server.address().port}`;
const env = { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: "aud-of-the-editor" };
const sign = ({ key = mine.privateKey, issuer = team, audience = env.ACCESS_AUD, expires = "5m" } = {}) =>
  new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime(expires).sign(key);
const ask = (token, e = env, url = "https://write.example.com/api/info") =>
  allowed(new Request(url, { headers: token ? { "cf-access-jwt-assertion": token } : {} }), e);

test("Access が署名した、自分宛ての札だけを通す", async () => {
  assert.equal(await ask(await sign()), true);
  assert.equal(await ask(null), false, "札がない");
  assert.equal(await ask("abc.def.ghi"), false, "札の形をしていない");
  assert.equal(await ask(await sign({ key: other.privateKey })), false, "よその鍵で署名した");
  assert.equal(await ask(await sign({ audience: "another-app" })), false, "よそのアプリケーション宛て");
  assert.equal(await ask(await sign({ issuer: "https://evil.cloudflareaccess.com" })), false, "よそのチームが出した");
  assert.equal(await ask(await sign({ expires: "-1m" })), false, "期限切れ");
});

test("チームの住所か AUD が入っていなければ、誰も通さない", async () => {
  const token = await sign();
  assert.equal(await ask(token, { ACCESS_TEAM_DOMAIN: team }), false);
  assert.equal(await ask(token, { ACCESS_AUD: env.ACCESS_AUD }), false);
  assert.equal(await ask(token, {}), false);
});

test("ACCESS_SKIP は、手元の住所から来たときだけ効く", async () => {
  assert.equal(await ask(null, { ...env, ACCESS_SKIP: "1" }, "http://localhost/api/info"), true);
  assert.equal(await ask(null, { ...env, ACCESS_SKIP: "1" }, "http://127.0.0.1:8787/api/info"), true);
  assert.equal(await ask(null, { ...env, ACCESS_SKIP: "1" }), false, "ネットに置いたものでは効かない");
  assert.equal(await ask(null, env, "http://localhost/api/info"), false);
});

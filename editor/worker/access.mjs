// 入口の鍵。Cloudflare Access が通した人のリクエストには、署名つきの札（JWT）が Cf-Access-Jwt-Assertion に付いてくる。
// それを、Access の公開鍵で確かめる。札がない・偽物・期限切れ・よその宛先なら、通さない。
// （Access の設定が外れていても、workers.dev などの別の住所から来ても、ここで止まる）
import { createRemoteJWKSet, jwtVerify } from "jose";

const keys = new Map(); // 発行元 → 公開鍵の取り口（鍵は jose が覚えていて、入れ替わったら取り直す）

/**
 * env.ACCESS_TEAM_DOMAIN  Zero Trust のチームの住所（例：tolpaz.cloudflareaccess.com）
 * env.ACCESS_AUD          Access のアプリケーションの AUD タグ
 * env.ACCESS_SKIP         "1" なら確かめない。手元の wrangler dev（.dev.vars）でだけ使う。手元の住所から来たときしか効かない
 */
export async function allowed(request, env) {
  const host = new URL(request.url).hostname;
  if (env.ACCESS_SKIP === "1" && (host === "localhost" || host === "127.0.0.1")) return true;
  const team = String(env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/\/+$/, "");
  const audience = String(env.ACCESS_AUD ?? "").trim();
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!team || !audience || !token) return false;
  const issuer = /^https?:\/\//.test(team) ? team : `https://${team}`;
  if (!keys.has(issuer)) keys.set(issuer, createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`)));
  try {
    await jwtVerify(token, keys.get(issuer), { issuer, audience });
    return true;
  } catch {
    return false;
  }
}

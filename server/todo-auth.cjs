const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { dataDir } = require("./birthdays.cjs");
const file = path.join(dataDir, "todo-auth.json");
const lock = file + ".lock";
const authority = "https://login.microsoftonline.com/consumers/oauth2/v2.0/";
const scope = "https://graph.microsoft.com/Tasks.Read offline_access";
const pending = new Map();
const validId = id => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
function read() {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return null; throw Error("Connexion Microsoft illisible."); }
}
function write(data) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const tmp = file + "." + crypto.randomBytes(8).toString("hex");
  fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600, flag: "wx" });
  fs.renameSync(tmp, file);
}
async function post(endpoint, data) {
  const response = await fetch(authority + endpoint, { method: "POST",
    body: new URLSearchParams(data), signal: AbortSignal.timeout(20000) });
  return { ok: response.ok, data: await response.json() };
}
async function start(clientId, session) {
  if (!validId(clientId)) throw Error("Identifiant d’application Microsoft invalide.");
  const r = await post("devicecode", { client_id: clientId, scope });
  if (!r.ok || !r.data.device_code || !r.data.user_code) throw Error("Microsoft n’a pas accepté cette application. Vérifie son inscription et l’accès client public.");
  const uri = new URL(r.data.verification_uri);
  if (uri.protocol !== "https:" || !["microsoft.com","www.microsoft.com","login.microsoftonline.com"].includes(uri.hostname))
    throw Error("Adresse de connexion Microsoft inattendue.");
  const interval = Math.max(5, Number(r.data.interval) || 5) * 1000;
  pending.set(session, { clientId, deviceCode: r.data.device_code, expires: Date.now() + Number(r.data.expires_in) * 1000,
    interval, next: Date.now() + interval, polling: false });
  return { code: r.data.user_code, url: uri.href, interval: interval / 1000, expiresIn: r.data.expires_in };
}
async function poll(session) {
  const p = pending.get(session);
  if (!p || Date.now() >= p.expires) { pending.delete(session); throw Error("La demande a expiré. Relance la connexion."); }
  if (p.polling || Date.now() < p.next) return { state: "pending" };
  p.polling = true;
  try {
    const r = await post("token", { grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      client_id: p.clientId, device_code: p.deviceCode });
    p.next = Date.now() + p.interval;
    if (!r.ok) {
      if (r.data.error === "slow_down") { p.interval += 5000; p.next = Date.now() + p.interval; return { state: "pending" }; }
      if (r.data.error === "authorization_pending") return { state: "pending" };
      pending.delete(session); throw Error("Connexion refusée ou expirée. Relance la demande.");
    }
    if (!r.data.refresh_token || !r.data.access_token) throw Error("Microsoft n’a pas fourni de connexion durable.");
    write({ clientId: p.clientId, refreshToken: r.data.refresh_token, accessToken: r.data.access_token,
      expiresAt: Date.now() + Number(r.data.expires_in) * 1000 });
    pending.delete(session);
    return { state: "connected" };
  } finally { p.polling = false; }
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function accessToken() {
  let a = read();
  if (!a) throw Error("Connexion Microsoft à configurer.");
  if (a.accessToken && a.expiresAt > Date.now() + 120000) return a.accessToken;
  const until = Date.now() + 30000;
  let fd;
  while (fd === undefined && Date.now() < until) {
    try { fd = fs.openSync(lock, "wx", 0o600); }
    catch (e) {
      if (e.code !== "EEXIST") throw e;
      try { if (Date.now() - fs.statSync(lock).mtimeMs > 90000) fs.unlinkSync(lock); } catch {}
      await wait(200);
    }
  }
  if (fd === undefined) throw Error("Connexion Microsoft occupée.");
  try {
    a = read();
    if (!a) throw Error("Connexion Microsoft à configurer.");
    if (a.accessToken && a.expiresAt > Date.now() + 120000) return a.accessToken;
    const r = await post("token", { grant_type: "refresh_token", client_id: a.clientId,
      refresh_token: a.refreshToken, scope });
    if (!r.ok || !r.data.access_token) throw Error("Connexion Microsoft à renouveler.");
    const next = { ...a, accessToken: r.data.access_token,
      refreshToken: r.data.refresh_token || a.refreshToken, expiresAt: Date.now() + Number(r.data.expires_in) * 1000 };
    write(next);
    return next.accessToken;
  } finally { fs.closeSync(fd); try { fs.unlinkSync(lock); } catch {} }
}
async function graphPages(address) {
  const token = await accessToken(), result = [];
  for (let n = 0; address && n < 50; n++) {
    const url = new URL(address);
    if (url.origin !== "https://graph.microsoft.com" || !url.pathname.startsWith("/v1.0/me/todo/")) throw Error("Adresse Graph invalide.");
    const response = await fetch(url, { headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw Error("Microsoft Graph a refusé la lecture des tâches.");
    const data = await response.json();
    if (!Array.isArray(data.value)) throw Error("Réponse Microsoft invalide.");
    result.push(...data.value);
    address = data["@odata.nextLink"];
  }
  return result;
}
module.exports = { start, poll, accessToken, graphPages, connected: () => !!read(), validId };

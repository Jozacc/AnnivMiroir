const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const net = require("node:net");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const mirrorSettings = require("./mirror-settings.cjs");
const { makeWebClip } = require("./ios-webclip.cjs");
const todoAuth = require("./todo-auth.cjs");
const todoPrefs = require("./todo-prefs.cjs");
const run = promisify(execFile);
let applyingSettings = false;
const {dataDir, readPeople, writePeople, validatePerson} = require("./birthdays.cjs");
const port = Number(process.env.BIRTHDAY_PORT || 8443);
const authFile = path.join(dataDir, "auth.json");
const sessions = new Map(), attempts = new Map();
const allowedHosts = new Set((process.env.BIRTHDAY_HOSTS || "localhost,127.0.0.1").split(",").map(s=>s.trim().toLowerCase()));
const networks = new net.BlockList();
networks.addSubnet("127.0.0.0", 8, "ipv4");
if (process.env.BIRTHDAY_LAN_CIDR) {
  const [address, bits] = process.env.BIRTHDAY_LAN_CIDR.split("/");
  if (net.isIP(address)!==4 || !/^\d+$/.test(bits || "") || +bits>32) throw Error("Réseau IPv4 invalide.");
  networks.addSubnet(address, +bits, "ipv4");
}
const publicDir = process.env.BIRTHDAY_WEB_DIR || (fs.existsSync(path.join(__dirname,"public"))
  ? path.join(__dirname,"public") : path.join(__dirname,"..","web"));
const assets = new Map([
  ["/", ["index.html","text/html; charset=utf-8"]],
  ["/app.js", ["app.js","text/javascript; charset=utf-8"]],
  ["/modules.js", ["modules.js","text/javascript; charset=utf-8"]],
  ["/core.js", ["core.js","text/javascript; charset=utf-8"]],
  ["/style.css", ["style.css","text/css; charset=utf-8"]],
  ["/manifest.webmanifest", ["manifest.webmanifest","application/manifest+json"]],
  ["/sw.js", ["sw.js","text/javascript; charset=utf-8"]],
  ["/icon.svg", ["icon.svg","image/svg+xml"]],
  ["/icon-192.png", ["icon-192.png","image/png"]],
  ["/icon-512.png", ["icon-512.png","image/png"]],
  ["/apple-touch-icon.png", ["apple-touch-icon.png","image/png"]],
  ["/apple-touch-icon-manager-v3.png", ["apple-touch-icon-manager-v3.png","image/png"]],
  ["/manager-192.png", ["manager-192.png","image/png"]],
  ["/manager-512.png", ["manager-512.png","image/png"]]
]);
function hashToken(s) { return crypto.createHash("sha256").update(s).digest("hex"); }
function session(req) {
  const token = (req.headers.cookie || "").split(";").map(s=>s.trim()).find(s=>s.startsWith("mirror_session="))?.slice(15);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const key = hashToken(token), expires = sessions.get(key);
  if (!expires || expires < Date.now()) { sessions.delete(key); return null; }
  return key;
}
function issue(res) {
  const token = crypto.randomBytes(32).toString("base64url");
  sessions.set(hashToken(token), Date.now() + 30*86400*1000);
  res.setHeader("Set-Cookie", "mirror_session=" + token + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000");
}
function checkPassword(pw) {
  if (typeof pw !== "string" || pw.length > 256) return false;
  const auth = JSON.parse(fs.readFileSync(authFile, "utf8"));
  const actual = crypto.scryptSync(pw, auth.salt, 64);
  const expected = Buffer.from(auth.hash, "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
}
function reply(res, status, value) {
  res.writeHead(status, {"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"});
  res.end(JSON.stringify(value));
}
function body(req, limit = 16384) {
  return new Promise((resolve,reject)=>{
    let data = "";
    req.setEncoding("utf8");
    req.on("data", chunk=>{ data+=chunk; if (data.length>limit) {reject(Error("Requête trop grande.")); req.destroy();} });
    req.on("end",()=>{try {resolve(JSON.parse(data));} catch {reject(Error("JSON invalide."));}});
    req.on("error",reject);
  });
}
function localClient(ip) { return net.isIP(ip || "")===4 && networks.check(ip,"ipv4"); }
function hostAllowed(host) {
  try {
    const u = new URL("https://" + host);
    return !u.username && !u.password && u.port === String(port) && allowedHosts.has(u.hostname.toLowerCase());
  } catch { return false; }
}
const server = https.createServer({
  key: fs.readFileSync(path.join(dataDir,"tls","server.key")),
  cert: fs.readFileSync(path.join(dataDir,"tls","server.crt")),
  minVersion: "TLSv1.2"
}, async (req,res)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("X-Frame-Options","DENY");
  res.setHeader("Content-Security-Policy","default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (!localClient(req.socket.remoteAddress) || !hostAllowed(req.headers.host)) return reply(res,403,{error:"Accès refusé."});
  let url;
  try { url = new URL(req.url, "https://" + req.headers.host); }
  catch { return reply(res,400,{error:"Adresse invalide."}); }
  const method = req.method;
  if (!["GET","HEAD"].includes(method)) {
    if (req.headers.origin !== "https://" + req.headers.host ||
        !String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json"))
      return reply(res,403,{error:"Origine invalide."});
  }
  try {
    if ((method==="GET" || method==="HEAD") && url.pathname==="/Miroir-Manager-iPhone.mobileconfig") {
      const icon=fs.readFileSync(path.join(publicDir,"apple-touch-icon-manager-v3.png"));
      const profile=makeWebClip("https://" + req.headers.host,icon);
      res.writeHead(200,{"Content-Type":"application/x-apple-aspen-config",
        "Content-Disposition":'inline; filename="Miroir-Manager-iPhone.mobileconfig"',"Cache-Control":"no-store"});
      return res.end(method==="HEAD" ? undefined : profile);
    }
    if ((method==="GET" || method==="HEAD") && url.pathname==="/runtime.js") {
      res.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"no-store"});
      return res.end(method==="HEAD" ? undefined : 'globalThis.ANNIV_RUNTIME = { mode: "server" };');
    }
    if ((method==="GET" || method==="HEAD") && assets.has(url.pathname)) {
      const [file,type]=assets.get(url.pathname);
      res.writeHead(200, {"Content-Type":type,"Cache-Control":file==="sw.js"?"no-cache":"no-store"});
      return res.end(method==="HEAD" ? undefined : fs.readFileSync(path.join(publicDir,file)));
    }
    if (url.pathname==="/api/session" && method==="GET") return reply(res,200,{authenticated:!!session(req)});
    if (url.pathname==="/api/login" && method==="POST") {
      const ip=req.socket.remoteAddress, now=Date.now();
      const a=attempts.get(ip) || {count:0,until:now+15*60*1000};
      if (a.until<now) {a.count=0; a.until=now+15*60*1000;}
      if (a.count>=10) return reply(res,429,{error:"Trop de tentatives. Réessaie dans 15 minutes."});
      const data=await body(req);
      if (!checkPassword(data.password)) {a.count++; attempts.set(ip,a); return reply(res,401,{error:"Mot de passe incorrect."});}
      attempts.delete(ip); issue(res); return reply(res,200,{ok:true});
    }
    const current=session(req);
    if (!current) return reply(res,401,{error:"Connexion requise."});
    if (url.pathname==="/api/todo/status" && method==="GET")
      return reply(res,200,{connected:todoAuth.connected()});
    if (url.pathname==="/api/todo/connect" && method==="POST") {
      const data=await body(req);
      return reply(res,200,await todoAuth.start(data.clientId,current));
    }
    if (url.pathname==="/api/todo/poll" && method==="POST")
      return reply(res,200,await todoAuth.poll(current));
    if (url.pathname==="/api/todo/lists" && method==="GET") {
      const lists=await todoAuth.graphPages("https://graph.microsoft.com/v1.0/me/todo/lists");
      return reply(res,200,lists.map(l=>({id:l.id,name:l.displayName})));
    }
    if (url.pathname==="/api/todo/prefs" && method==="GET") return reply(res,200,todoPrefs.read());
    if (url.pathname==="/api/todo/prefs" && method==="PUT") {
      const p=await body(req);
      if (p.listId) {
        const lists=await todoAuth.graphPages("https://graph.microsoft.com/v1.0/me/todo/lists");
        if (!lists.some(l=>l.id===p.listId)) throw Error("Liste Microsoft introuvable.");
      }
      todoPrefs.write(p);
      return reply(res,200,todoPrefs.read());
    }
    if (url.pathname==="/api/logout" && method==="POST") {
      sessions.delete(current);
      res.setHeader("Set-Cookie","mirror_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
      return reply(res,200,{ok:true});
    }
    if (url.pathname==="/api/modules" && method==="GET")
      return reply(res,200,mirrorSettings.describe(mirrorSettings.loadModules()));
    if (url.pathname==="/api/modules" && method==="POST") {
      if (applyingSettings) return reply(res,409,{error:"Une mise à jour est déjà en cours."});
      const action=await body(req);
      if (applyingSettings) return reply(res,409,{error:"Une mise à jour est déjà en cours."});
      applyingSettings=true;
      try {
        const modules=mirrorSettings.loadModules();
        const previous=mirrorSettings.readSettings();
        const next=mirrorSettings.update(modules,action);
        mirrorSettings.writeSettings(next);
        try {
          await run("systemctl",["--user","restart","magicmirror.service"],{timeout:45000});
          await run("systemctl",["--user","restart","mirror-display.service"],{timeout:45000});
        } catch {
          mirrorSettings.writeSettings(previous);
          await run("systemctl",["--user","restart","magicmirror.service"],{timeout:45000}).catch(()=>{});
          throw Error("Le miroir n’a pas pu être relancé. Les réglages précédents ont été restaurés.");
        }
        return reply(res,200,mirrorSettings.describe(modules,next));
      } finally { applyingSettings=false; }
    }
    if (url.pathname==="/api/password" && method==="PUT") {
      const data=await body(req);
      if (!checkPassword(data.current)) return reply(res,400,{error:"Mot de passe actuel incorrect."});
      if (typeof data.next!=="string" || data.next.length<12 || data.next.length>256)
        return reply(res,400,{error:"Choisis un mot de passe de 12 à 256 caractères."});
      const salt=crypto.randomBytes(16).toString("hex"), hash=crypto.scryptSync(data.next,salt,64).toString("hex");
      const tmp=authFile+".tmp";
      fs.writeFileSync(tmp,JSON.stringify({salt,hash})+"\n",{mode:0o600});
      fs.renameSync(tmp,authFile);
      sessions.clear(); issue(res);
      return reply(res,200,{ok:true});
    }
    if (url.pathname==="/api/people" && method==="GET") return reply(res,200,readPeople());
    if (url.pathname==="/api/import" && method==="POST") {
      const data=await body(req,1000000);
      if (!Array.isArray(data?.people) || data.people.length>1000) throw Error("Import invalide.");
      const incoming=data.people.map(p=>validatePerson(p)), list=readPeople();
      const key=p=>p.name.trim().toLocaleLowerCase("fr")+"\n"+p.date;
      const keys=new Set(list.map(key));
      let added=0;
      for (const p of incoming) {
        if (keys.has(key(p))) continue;
        if (list.length>=1000) throw Error("La liste dépasse 1 000 personnes.");
        list.push({id:crypto.randomUUID(),...p}); keys.add(key(p)); added++;
      }
      if (added) writePeople(list);
      return reply(res,200,{people:list,added});
    }
    if (url.pathname==="/api/people" && method==="POST") {
      const person=validatePerson(await body(req)), list=readPeople();
      if (list.length>=1000) return reply(res,400,{error:"Liste pleine."});
      list.push({id:crypto.randomUUID(),...person}); writePeople(list); return reply(res,201,list);
    }
    const match=url.pathname.match(/^\/api\/people\/([a-f0-9-]{36})$/);
    if (match && (method==="PUT" || method==="DELETE")) {
      const data=await body(req), list=readPeople(), i=list.findIndex(p=>p.id===match[1]);
      if (i<0) return reply(res,404,{error:"Personne introuvable."});
      if (method==="PUT") list[i]={id:match[1],...validatePerson(data)}; else list.splice(i,1);
      writePeople(list); return reply(res,200,list);
    }
    return reply(res,404,{error:"Page introuvable."});
  } catch (e) {
    if (!res.headersSent && !res.destroyed) reply(res,400,{error:e.message || "Erreur de requête."});
  }
});
setInterval(()=>{
  const now=Date.now();
  for (const [k,v] of sessions) if (v<now) sessions.delete(k);
  for (const [k,v] of attempts) if (v.until<now) attempts.delete(k);
},60000).unref();
server.listen(port,"0.0.0.0",()=>console.log("Gestion des anniversaires disponible sur HTTPS, port "+port));

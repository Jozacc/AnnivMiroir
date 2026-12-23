const http=require("node:http"), fs=require("node:fs"), path=require("node:path");
const dir=path.join(__dirname,"..","web");
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",
  ".webmanifest":"application/manifest+json"};
const files=new Set(["index.html","style.css","runtime.js","core.js","app.js","modules.js","sw.js","manifest.webmanifest",
  "icon.svg","icon-192.png","icon-512.png","apple-touch-icon.png","apple-touch-icon-manager-v3.png","manager-192.png","manager-512.png"]);
http.createServer((req,res)=>{
  let name;
  try { name=decodeURIComponent(new URL(req.url,"http://localhost").pathname).slice(1) || "index.html"; }
  catch { res.writeHead(400).end(); return; }
  if (!["GET","HEAD"].includes(req.method) || !files.has(name)) { res.writeHead(404).end(); return; }
  res.writeHead(200,{"Content-Type":types[path.extname(name)],"Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"});
  res.end(req.method==="HEAD" ? undefined : fs.readFileSync(path.join(dir,name)));
}).listen(Number(process.env.PORT || 4173),"127.0.0.1",()=>console.log("Miroir Manager : http://localhost:"+(process.env.PORT || 4173)));

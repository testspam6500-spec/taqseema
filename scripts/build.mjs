import {build, transform} from "esbuild";
import {readFileSync, readdirSync, mkdirSync, writeFileSync} from "node:fs";
import {extname} from "node:path";
import {createHash} from "node:crypto";

const pages = process.argv.includes("--pages");
// The Pages build uses the public Worker. Local development uses its own D1 emulator.
const api = pages ? "https://taqseema-kora-7.sociableaccordion128.chatgpt.site/api/game" : "/api/game";
const cfg = { bundle:true, minify:true, format:"esm", target:"es2022", write:false };
const client = await build({
  ...cfg, entryPoints:["app/main.tsx"],
  define:{"process.env.NODE_ENV":'"production"', "process.env.GAME_API":JSON.stringify(api)}
});
const css = await transform(readFileSync("app/globals.css","utf8"),{loader:"css",minify:true});
const files = new Map(readdirSync("public").map(file=>[file,readFileSync("public/"+file)]));
const version=createHash("sha256").update(client.outputFiles[0].contents).update(css.code).digest("hex").slice(0,12);
const html=readFileSync("app/index.html","utf8")
  .replace('src="./app.js"',`src="./app.js?v=${version}"`)
  .replace('href="./app.css"',`href="./app.css?v=${version}"`);
files.set("index.html",Buffer.from(html));
files.set("app.js",client.outputFiles[0].contents);
files.set("app.css",Buffer.from(css.code));

if (pages) {
  mkdirSync("docs",{recursive:true});
  for(const [file,bytes] of files) writeFileSync("docs/"+file,bytes);
  writeFileSync("docs/.nojekyll","");
  console.log("Built connected GitHub Pages app in docs/.");
} else {
  const types = {".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",
    ".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".webp":"image/webp",
    ".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};
  const assets = {};
  for(const [file,bytes] of files){
    const path=file==="index.html"?"/":"/"+file;
    assets[path]={type:types[extname(file)],body:Buffer.from(bytes).toString("base64"),
      etag:'"'+createHash("sha256").update(bytes).digest("hex").slice(0,24)+'"'};
  }
  const server=await build({...cfg,entryPoints:["worker/index.ts"],platform:"browser"});
  mkdirSync("dist/server",{recursive:true});
  writeFileSync("dist/server/index.js","const ASSETS="+JSON.stringify(assets)+";\n"+server.outputFiles[0].text);
  console.log("Built Worker with",Object.keys(assets).length,"assets.");
}

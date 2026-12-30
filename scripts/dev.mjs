import {createServer} from "node:http";
import {mkdirSync,statSync} from "node:fs";
import {localDb} from "./local-db.mjs";
mkdirSync(".sites-runtime",{recursive:true});
const DB=localDb(".sites-runtime/preview.db");
createServer(async (request,response)=>{
  try{
    const mod=await import("../dist/server/index.js?"+statSync("dist/server/index.js").mtimeMs);
    const chunks=[];
    for await (const chunk of request)chunks.push(chunk);
    const req=new Request("http://127.0.0.1:5173"+request.url,{method:request.method,headers:request.headers,body:chunks.length?Buffer.concat(chunks):undefined});
    const res=await mod.default.fetch(req,{DB});
    response.writeHead(res.status,Object.fromEntries(res.headers));
    response.end(Buffer.from(await res.arrayBuffer()));
  }catch(error){
    console.error(error.message);
    response.writeHead(500);response.end();
  }
}).listen(5173,"127.0.0.1",()=>console.log("Local: http://127.0.0.1:5173/"));

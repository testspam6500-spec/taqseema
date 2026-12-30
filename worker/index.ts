import {POST} from "../app/api/game/route";

declare const ASSETS: Record<string,{type:string;body:string;etag:string}>;
export default {
  async fetch(request:Request,env:Cloudflare.Env) {
    const {pathname} = new URL(request.url);
    if(pathname==="/api/game" && request.method==="POST")return POST(request,env);
    if(request.method!=="GET" && request.method!=="HEAD") return new Response(null,{status:405});
    if(!Object.hasOwn(ASSETS,pathname))return new Response("Not found",{status:404});
    const asset=ASSETS[pathname];
    const headers={
      "Content-Type":asset.type,"ETag":asset.etag,
      "Cache-Control":pathname==="/"?"no-store":"public, max-age=0, must-revalidate",
      "Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'"
    };
    if(request.headers.get("if-none-match")===asset.etag)return new Response(null,{status:304,headers});
    const bytes=Uint8Array.from(atob(asset.body),s=>s.charCodeAt(0));
    return new Response(request.method==="HEAD"?null:bytes,{headers});
  }
};

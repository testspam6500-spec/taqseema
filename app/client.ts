import type { Game } from "./shared";
import { previewRequest } from "./preview";
const api = process.env.GAME_API || "/api/game";

// Old bookmarks can still open their original local demo. Never upload demo votes.
function legacyDemo() {
  const id = new URLSearchParams(location.search).get("g");
  try { return !!id && !!localStorage.getItem("taqseema.preview."+id) }
  catch { return false }
}
export const isPreview = legacyDemo();
type Recent = {id:string; title:string; field:string; starts:number; zone:string; photo:number};
export const managerKey = (id:string) => "taqseema.captain."+id;
export const recentKey = isPreview?"taqseema.preview.recents":"taqseema.recents";
export function readRecent():Recent[] {
  try { return JSON.parse(localStorage.getItem(recentKey) || "[]") } catch {return []}
}
export function remember(game:Game) {
  const {squad:id,field,photo,starts,zone} = game.match;
  const item = {id,title:game.title,field,photo,starts,zone};
  const recent = readRecent().filter(r=>r.id!==id);
  localStorage.setItem(recentKey,JSON.stringify([item,...recent]));
}
function playerKey() {
  let key = localStorage.getItem("taqseema.player");
  if(!key) {
    key = crypto.randomUUID();
    localStorage.setItem("taqseema.player",key);
  }
  return key;
}
export async function call<T>(squad:string, action:string, body:Record<string,unknown>={}):Promise<T> {
  if(isPreview) return previewRequest(squad,action,body) as T;
  let payload;
  try {
    const needsAdmin=["create","read","next","score"].includes(action);
    const admin=needsAdmin ? localStorage.getItem(managerKey(squad)) || undefined : undefined;
    payload=JSON.stringify({squad,action,player:playerKey(),admin,...body});
  } catch {throw Error("فعّل تخزين المتصفح عشان نحفظ تصويتك ونميّز جهازك.")}
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),14000);
  try {
    const r = await fetch(api,{
      method:"POST",headers:{"Content-Type":"application/json"},body:payload,
      credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:controller.signal
    }).catch(()=>{
      if(controller.signal.aborted)throw Error("الخادم اتأخّر في الرد. جرّب تاني.");
      throw Error("تعذّر الاتصال بخادم المباراة. تأكّد من الشبكة وجرّب تاني.");
    });
    const parsed = await r.json().catch(()=>{throw Error("تعذّر تحميل البيانات. جرّب تاني.")});
    if(!r.ok) throw Error((parsed as {error?:string}).error||"حصل خطأ. جرّب تاني.");
    return parsed as T;
  } finally {clearTimeout(timeout)}
}
export const gameLink = (id:string) => new URL("?g="+encodeURIComponent(id),location.href).href;
export function problem(err:unknown) {return err instanceof Error?err.message:"حصل خطأ، جرّب تاني."}
export async function copy(text:string,notify:(msg:string)=>void) {
  try {
    await navigator.clipboard.writeText(text);
    notify("اتنسخ بنجاح!");
  } catch { window.prompt("انسخ النص ده",text); }
}

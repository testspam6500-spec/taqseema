import { z } from "zod";
import { jokes, voteOptions } from "../../shared";

const code = z.string().uuid();
const label = (max:number) => z.string().trim().min(1).max(max)
  .refine(v => /[\p{L}\p{N}]/u.test(v) && !/[\p{Cc}\p{Cf}<>]/u.test(v))
  .transform(v => v.normalize("NFC").replace(/\s+/g," "));
const draft = z.object({
  field:label(55), photo:z.number().int().min(0).max(3),
  starts:z.number().int().positive().safe(),
  zone:z.string().min(1).max(60).refine(timeZone=>{
    try {new Intl.DateTimeFormat("ar",{timeZone});return true} catch {return false}
  }),
  capacity:z.number().int().min(4).max(30),
  joke:z.number().int().min(0).max(jokes.length-1)
});
const round = z.number().int().positive().max(1000000);
const goal = z.number().int().min(0).max(99);
const input = z.intersection(
  z.object({squad:code,player:code,admin:code.optional()}),
  z.discriminatedUnion("action",[
    z.object({action:z.literal("create"),title:label(32),draft}),
    z.object({action:z.literal("next"),round,draft}),
    z.object({action:z.literal("read"),round:round.optional()}),
    z.object({action:z.literal("archive"),before:round.optional()}),
    z.object({action:z.literal("vote"),round,name:label(30),answer:z.enum(voteOptions)}),
    z.object({action:z.literal("score"),round,blue:goal,white:goal}),
    z.object({action:z.literal("rate"),round,rating:z.number().int().min(1).max(5)})
  ])
);

export const json = (value:unknown,status=200) => Response.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
export const fail = (error:string,status=400) => json({error},status);
async function fingerprint(value:string) {
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
export type RequestData = z.infer<typeof input>;

type Processor = (data:RequestData)=>Promise<Response>;
export const denied = () => fail("إدارة الماتش متاحة للكابتن بس.",403);
export const stale = () => fail("حالة الماتش اتغيّرت. افتح آخر ماتش وجرّب تاني.",409);
export const normalizeName = (name:string) => name.normalize("NFKC").toLowerCase().replace(/[\u0640\p{M}\s]/gu,"");

// Both deployments use the same validation, CORS policy and scoped identifiers.
const pagesOrigin = "https://testspam6500-spec.github.io";

export async function handleGame(req:Request,processGame:Processor) {
  const origin = req.headers.get("origin");
  const pages = origin===pagesOrigin;
  if(!pages && (req.headers.get("sec-fetch-site")==="cross-site" ||
      (origin!==null && origin!==new URL(req.url).origin))) {
    return fail("طلب غير صالح.",403);
  }
  if(req.method==="OPTIONS" && pages && req.headers.get("access-control-request-method")==="POST") {
    return new Response(null,{status:204,headers:{
      "Access-Control-Allow-Origin":pagesOrigin,
      "Access-Control-Allow-Methods":"POST",
      "Access-Control-Allow-Headers":"Content-Type",
      "Access-Control-Max-Age":"600",
      "Vary":"Origin, Access-Control-Request-Method, Access-Control-Request-Headers"
    }});
  }
  if(req.method!=="POST")return new Response(null,{status:405,headers:{Allow:"POST, OPTIONS"}});
  const result = await post(req,processGame);
  if(pages)result.headers.set("Access-Control-Allow-Origin",pagesOrigin);
  result.headers.set("Vary","Origin");
  return result;
}

async function post(req:Request,processGame:Processor) {
  if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")
    return fail("طلب غير صالح.",403);
  if(Number(req.headers.get("content-length"))>4096) return fail("الطلب كبير جدًا.",413);
  const result = input.safeParse(await req.json().catch(()=>null));
  if(!result.success) return fail("راجع البيانات والاسم والموعد وجرّب تاني.");
  try {
    const data=result.data;
    if(data.action==="create" || data.action==="next") {
      if(!data.admin) return denied();
      const delay=data.draft.starts-Date.now();
      if(delay<=0 || delay>367*86400000) return fail("اختار موعد جاي خلال السنة الجاية.");
    }
    if(data.action==="vote" && !normalizeName(data.name))return fail("اكتب اسمك الأول يا نجم.");
    data.player=await fingerprint(data.squad+"/player/"+data.player);
    if(data.admin)data.admin=await fingerprint(data.squad+"/admin/"+data.admin);
    return await processGame(data);
  } catch(error) {
    if(/unique constraint failed: ballots/i.test(String(error)))
      return fail("الاسم ده موجود. زوّد لقبك عشان نعرفك.",409);
    if(/unique constraint failed/i.test(String(error))) return fail("الماتش ده اتسجّل قبل كده.",409);
    return fail("مش قادرين نحفظ أو نحمّل البيانات دلوقتي. جرّب تاني.",500);
  }
}

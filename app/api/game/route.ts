import { z } from "zod";

import { and, asc, avg, count, desc, eq, lt } from "drizzle-orm";
import { getDb } from "../../../db";
import { ballots, matches, squads } from "../../../db/schema";
import { jokes, voteOptions, type Game } from "../../shared";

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

const json = (value:unknown,status=200) => Response.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
const fail = (error:string,status=400) => json({error},status);
async function fingerprint(value:string) {
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
type RequestData = z.infer<typeof input>;

async function processGame(data: RequestData, env: Cloudflare.Env) {
  const db = getDb(env);
  const {squad} = data;
  const player = await fingerprint(squad + "/player/" + data.player);
  const admin = data.admin ? await fingerprint(squad + "/admin/" + data.admin) : null;
  const denied = () => fail("إدارة الماتش متاحة للكابتن بس.",403);
  const stale = () => fail("حالة الماتش اتغيّرت. افتح آخر ماتش وجرّب تاني.",409);
  if (data.action==="create" || data.action==="next") {
    if(!admin) return denied();
    const delay = data.draft.starts - Date.now();
    if(delay<=0 || delay>367*86400000) return fail("اختار موعد جاي خلال السنة الجاية.");
    if (data.action==="create") {
      await db.batch([
        db.insert(squads).values({id:squad,title:data.title,manager:admin}),
        db.insert(matches).values({...data.draft,squad,round:1})
      ]);
      return json({ok:true},201);
    }
  }

  const [team] = await db.select().from(squads).where(eq(squads.id,squad));
  if(!team) return fail("الرابط ده مش موجود. اتأكد إنك نسخته كامل.",404);
  const manager = team.manager===admin;
  if(data.action==="archive") {
    const rows = await db.select({
      field:matches.field,photo:matches.photo,starts:matches.starts,zone:matches.zone,
      round:matches.round,blue:matches.blue,white:matches.white
    }).from(matches).where(and(eq(matches.squad,squad),lt(matches.round,data.before??1000001)))
      .orderBy(desc(matches.round)).limit(20);
    return json(rows);
  }

  const [current] = await db.select().from(matches).where(eq(matches.squad,squad))
    .orderBy(desc(matches.round)).limit(1);
  if(!current) return stale();
  const target = data.round ?? current.round;
  const match = target===current.round ? current :
    (await db.select().from(matches).where(and(eq(matches.squad,squad),eq(matches.round,target))))[0];
  if(!match) return fail("الماتش ده مش موجود.",404);
  const scope = and(eq(ballots.squad,squad),eq(ballots.round,target));
  const own = and(scope,eq(ballots.member,player));
  const open = match.blue===null && target===current.round;

  switch(data.action) {
    case "next": {
      if(!manager) return denied();
      if(current.round!==target || match.blue===null) return stale();
      // The compound primary key lets only one simultaneous renewal win.
      const saved = await db.insert(matches).values({...data.draft,squad,round:target+1})
        .onConflictDoNothing().returning({round:matches.round});
      return saved.length ? json({ok:true},201) : stale();
    }
    case "score": {
      if(!manager) return denied();
      if(!open) return stale();
      const saved = await env.DB!.prepare("UPDATE matches SET blue=?, white=? WHERE squad=? AND round=? AND blue IS NULL")
        .bind(data.blue,data.white,squad,target).run();
      return saved.meta.changes ? json({ok:true}) : stale();
    }
    case "vote": {
      if(!open) return stale();
      const key = data.name.normalize("NFKC").toLowerCase().replace(/[\u0640\p{M}\s]/gu,"");
      if(!key) return fail("اكتب اسمك الأول يا نجم.");
      // Test the round again inside the write so a late vote can't land after the score.
      const result = await env.DB!.prepare(`
        INSERT INTO ballots (squad,round,member,name,normalized,answer,created)
        SELECT ?,?,?,?,?,?,? WHERE EXISTS
          (SELECT 1 FROM matches WHERE squad=? AND round=? AND blue IS NULL)
        ON CONFLICT(squad,round,member) DO UPDATE SET
          name=excluded.name, normalized=excluded.normalized, answer=excluded.answer
      `).bind(squad,target,player,data.name,key,data.answer,Date.now(),squad,target).run();
      return result.meta.changes ? json({ok:true}) : stale();
    }
    case "rate": {
      if(match.blue===null) return fail("التقييم بيفتح بعد تسجيل النتيجة.");
      const saved = await db.update(ballots).set({rating:data.rating}).where(own)
        .returning({rating:ballots.rating});
      return saved.length ? json({ok:true}) : fail("التقييم للمصوّتين في الماتش ده بس.",403);
    }
    case "read": {
      const publicVote = {name:ballots.name,answer:ballots.answer};
      const [me] = await db.select({...publicVote,rating:ballots.rating}).from(ballots).where(own);
      const stats = await db.select({answer:ballots.answer,total:count(),rated:count(ballots.rating),
        average:avg(ballots.rating)}).from(ballots).where(scope).groupBy(ballots.answer);
      const counts = {yes:0,maybe:0,no:0};
      let sum=0, ratings=0;
      for (const row of stats) {
        counts[row.answer]=row.total;
        ratings+=row.rated;
        sum+=Number(row.average)*row.rated;
      }
      // Permission is per match, even for someone who voted in another round.
      const voters = manager || me ? await db.select(publicVote).from(ballots).where(scope)
        .orderBy(asc(ballots.created)) : null;
      const game:Game = {title:team.title, manager, match, latest:current.round, me:me??null,
        voters, counts, ratings, average:ratings?Math.round(sum*10/ratings)/10:null};
      return json(game);
    }
  }
}

// The same Worker serves the original app and the GitHub Pages client.
// The browser sends no account cookies. Captain and player checks run on every request.
const pagesOrigin = "https://testspam6500-spec.github.io";

export async function handleGame(req:Request,env:Cloudflare.Env) {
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
  const result = await post(req,env);
  if(pages)result.headers.set("Access-Control-Allow-Origin",pagesOrigin);
  result.headers.set("Vary","Origin");
  return result;
}

async function post(req:Request,env:Cloudflare.Env) {
  if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")
    return fail("طلب غير صالح.",403);
  if(Number(req.headers.get("content-length"))>4096) return fail("الطلب كبير جدًا.",413);
  const result = input.safeParse(await req.json().catch(()=>null));
  if(!result.success) return fail("راجع البيانات والاسم والموعد وجرّب تاني.");
  try {
    return await processGame(result.data,env);
  } catch(error) {
    if(/unique constraint failed: ballots/i.test(String(error)))
      return fail("الاسم ده موجود. زوّد لقبك عشان نعرفك.",409);
    if(/unique constraint failed/i.test(String(error))) return fail("الماتش ده اتسجّل قبل كده.",409);
    return fail("مش قادرين نحفظ أو نحمّل البيانات دلوقتي. جرّب تاني.",500);
  }
}

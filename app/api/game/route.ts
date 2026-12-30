import { and, asc, avg, count, desc, eq, lt } from "drizzle-orm";
import { getDb } from "../../../db";
import { ballots, matches, squads } from "../../../db/schema";
import type { Game } from "../../shared";
import { denied, fail, handleGame as dispatch, json, normalizeName, stale, type RequestData } from "./protocol";

export function handleGame(req:Request,env:Cloudflare.Env) {
  return dispatch(req, data=>processGame(data,env));
}

async function processGame(data:RequestData,env:Cloudflare.Env) {
  const db=getDb(env);
  const {squad,player,admin}=data;
  if(data.action==="create") {
    if(!admin)return denied();
    await db.batch([
      db.insert(squads).values({id:squad,title:data.title,manager:admin}),
      db.insert(matches).values({...data.draft,squad,round:1})
    ]);
    return json({ok:true},201);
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
      const key = normalizeName(data.name);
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

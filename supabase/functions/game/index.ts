import postgres from "postgres";
import { denied, fail, handleGame, json, normalizeName, stale, type RequestData } from "../../../app/api/game/protocol";
import type { Draft, Game, Match, Vote } from "../../../app/shared";

declare const Deno: {
  env:{get(name:string):string|undefined};
  serve(handler:(request:Request)=>Promise<Response>):void;
};

const url=Deno.env.get("SUPABASE_DB_URL");
if(!url)throw new Error("Missing database binding");
const sql=postgres(url,{prepare:false,max:1,idle_timeout:10,connect_timeout:7});
type Tx=postgres.TransactionSql;

async function addMatch(tx:Tx,squad:string,round:number,d:Draft) {
  await tx`insert into taqseema.matches
      (squad,round,field,photo,starts,zone,capacity,joke)
    values (${squad},${round},${d.field},${d.photo},${d.starts},${d.zone},${d.capacity},${d.joke})`;
}

async function run(tx:Tx,data:RequestData) {
  const {squad,admin,player}=data;
  if(data.action==="create") {
    if(!admin)return denied();
    await tx`insert into taqseema.squads (id,title,manager) values (${squad},${data.title},${admin})`;
    await addMatch(tx,squad,1,data.draft);
    return json({ok:true},201);
  }

  // Writers lock the group until commit. A vote cannot race with score or renewal.
  const read=data.action==="read" || data.action==="archive";
  const [team]=await tx<{title:string;manager:string}[]>`
    select title,manager from taqseema.squads where id=${squad}
    ${read?tx``:tx`for update`}`;
  if(!team)return fail("الرابط ده مش موجود. اتأكد إنك نسخته كامل.",404);
  const manager=team.manager===admin;
  if(data.action==="archive") {
    const archive=await tx`select field,photo,starts::float8 as starts,zone,round,blue,white
      from taqseema.matches where squad=${squad} and round<${data.before??1000001}
      order by round desc limit 20`;
    return json(archive);
  }
  const [row]=await tx<(Match & {latest:number})[]>`
    with current_match as (
      select max(round) as latest from taqseema.matches where squad=${squad}
    )
    select m.squad,m.round,m.field,m.photo,m.starts::float8 as starts,
           m.zone,m.capacity,m.joke,m.blue,m.white,c.latest
      from taqseema.matches m cross join current_match c
     where m.squad=${squad} and m.round=coalesce(${data.round??null}::int,c.latest)`;
  if(!row)return fail("الماتش ده مش موجود.",404);
  const {latest,...match}=row;
  const {round}=match;
  const open=round===latest && match.blue===null;
  switch(data.action) {
    case "next":
      if(!manager)return denied();
      if(round!==latest || match.blue===null || round>=1000000)return stale();
      await addMatch(tx,squad,round+1,data.draft);
      return json({ok:true},201);
    case "score":
      if(!manager)return denied();
      if(!open)return stale();
      await tx`update taqseema.matches set blue=${data.blue},white=${data.white}
        where squad=${squad} and round=${round}`;
      return json({ok:true});
    case "vote":
      if(!open)return stale();
      await tx`insert into taqseema.ballots (squad,round,member,name,normalized,answer,created)
        values (${squad},${round},${player},${data.name},${normalizeName(data.name)},${data.answer},${Date.now()})
        on conflict (squad,round,member) do update set
          name=excluded.name, normalized=excluded.normalized, answer=excluded.answer`;
      return json({ok:true});
    case "rate": {
      if(match.blue===null)return fail("التقييم بيفتح بعد تسجيل النتيجة.");
      const updated=await tx`update taqseema.ballots set rating=${data.rating}
        where squad=${squad} and round=${round} and member=${player}`;
      return updated.count?json({ok:true}):fail("التقييم للمصوّتين في الماتش ده بس.",403);
    }
    case "read": {
      const [me]=await tx<NonNullable<Game["me"]>[]>`
        select name,answer,rating from taqseema.ballots
        where squad=${squad} and round=${round} and member=${player}`;
      const [stats]=await tx<{yes:number;no:number;average:number|null;ratings:number}[]>`
        select count(*) filter (where answer='yes')::int as yes,
               count(*) filter (where answer='no')::int as no,
               round(avg(rating),1)::float8 as average, count(rating)::int as ratings
        from taqseema.ballots where squad=${squad} and round=${round}`;
      const voters=manager || me ? await tx<Vote[]>`
        select name,answer from taqseema.ballots where squad=${squad} and round=${round}
        order by created,member` : null;
      return json({
        title:team.title,manager,match,latest,me:me??null,voters,
        counts:{yes:stats.yes,no:stats.no,maybe:0},ratings:stats.ratings,average:stats.average
      } satisfies Game);
    }
  }
}

async function processGame(data:RequestData) {
  try {
    const mode=data.action==="read" || data.action==="archive"
      ? "isolation level repeatable read read only" : "isolation level read committed";
    return await sql.begin(mode,tx=>run(tx,data));
  } catch(error) {
    if(error instanceof postgres.PostgresError && error.code==="23505") {
      if(error.constraint_name==="unique_name")return fail("الاسم ده موجود. زوّد لقبك عشان نعرفك.",409);
      return stale();
    }
    // Never log player names, credentials, SQL arguments or database URLs.
    console.error("Match operation failed",data.action,error instanceof Error?error.name:"unknown");
    return fail("تعذّر الاتصال بقاعدة البيانات. جرّب تاني.",503);
  }
}
Deno.serve(req=>handleGame(req,processGame));

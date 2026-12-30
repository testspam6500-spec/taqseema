import type {Answer, Draft, Game, Match, Vote} from "./shared";

// GitHub Pages serves static files. Keep the preview separate from real matches.
type DemoRound = {match:Match; vote:Vote|null; rating:number|null};
type DemoLeague = {title:string; rounds:DemoRound[]};

function newRound(squad:string,round:number,draft:Draft):DemoRound{
  return {match:{...draft,squad,round,blue:null,white:null},vote:null,rating:null};
}

export function previewRequest(squad:string,action:string,body:Record<string,unknown>):unknown {
  const key="taqseema.preview."+squad;
  const save=(data:DemoLeague)=>{
    localStorage.setItem(key,JSON.stringify(data));
    return {ok:true};
  };
  if(action==="create"){
    return save({title:String(body.title),rounds:[newRound(squad,1,body.draft as Draft)]});
  }
  const raw=localStorage.getItem(key);
  if(!raw)throw Error("المعاينة دي على جهاز تاني. أنشئ ماتش تجريبي هنا.");
  const data:DemoLeague=JSON.parse(raw);
  const latest=data.rounds.length;
  if(action==="archive"){
    return data.rounds.map(r=>r.match).reverse().filter(m=>m.round<Number(body.before??Infinity)).slice(0,20);
  }
  const row=data.rounds[Number(body.round??latest)-1];
  if(!row)throw Error("الموعد مش موجود.");
  const {match,vote,rating}=row;
  const finished=match.blue!==null;
  switch(action){
    case "read": {
      const counts={yes:0,maybe:0,no:0};
      if(vote)counts[vote.answer]=1;
      return {
        title:data.title,manager:true,match,latest,counts,
        me:vote?{...vote,rating}:null,voters:vote?[vote]:[],
        average:rating,ratings:rating?1:0
      } satisfies Game;
    }
    case "vote":
      if(finished)break;
      row.vote={name:String(body.name).trim(), answer:body.answer as Answer};
      return save(data);
    case "score":
      if(finished)break;
      match.blue=Number(body.blue);
      match.white=Number(body.white);
      return save(data);
    case "rate":
      if(!finished||!vote)break;
      row.rating=Number(body.rating);
      return save(data);
    case "next":
      if(!finished||match.round!==latest)break;
      data.rounds.push(newRound(squad,latest+1,body.draft as Draft));
      return save(data);
  }
  throw Error("الماتش اتغيّر. افتح آخر موعد.");
}

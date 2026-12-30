import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CalendarDays, CalendarPlus, Check, Clock3, Copy, Ellipsis, History, KeyRound, LockKeyhole, MessageCircle, Share2, Shirt, Star, Trophy, UserRound } from "lucide-react";
import Booking from "./booking";
import { Banner, Modal } from "./design";
import { call, copy, gameLink, isPreview, managerKey, problem, remember } from "./client";
import { answers, dayText, hourText, jokes, voteOptions, type Answer, type Archive, type Game, type Match } from "./shared";

type Panel = "key"|"more"|"browse"|"score"|"next"|null;
type Mutation = (action:string,data:Record<string,unknown>,msg:string)=>Promise<void>;
const archiveAnswers=Object.keys(answers) as Answer[];
const icons={yes:"⚽",no:"🛋️"};

function Poll({game,change,busy}:{game:Game;change:Mutation;busy:boolean}) {
  const [name,setName]=useState(game.me?.name??localStorage.getItem("taqseema.name")??"");
  const nameInput=useRef<HTMLInputElement>(null);
  const [editing,setEditing]=useState(!game.me || game.me.answer==="maybe");
  async function vote(answer:typeof voteOptions[number]) {
    if(busy||!name.trim())return;
    try {
      await change("vote",{name,answer},"");
      localStorage.setItem("taqseema.name",name.trim());
      setEditing(false);
    } catch { /* The match view displays the API error. */ }
  }
  if(!editing && game.me) return <div className="answer row between"><b><Check/> {game.me.name} · {answers[game.me.answer]}</b>
    <button className="text-btn" onClick={()=>setEditing(true)}>عدّل صوتك</button></div>;
  return <section className="poll stack">
    <label>نازل تلعب؟
      <div className="field-input"><UserRound/><input ref={nameInput} className="control" autoComplete="given-name" aria-label="اسمك" placeholder="اكتب اسمك" required maxLength={30} value={name} onChange={e=>setName(e.target.value)}/></div>
    </label>
    <div className="choices">{voteOptions.map(k=><button key={k} disabled={busy} type="button" aria-label={answers[k]} aria-pressed={game.me?.answer===k} className={k}
      onClick={()=>{
        const input=nameInput.current!;
        if(!name.trim()){input.focus();input.setCustomValidity("اكتب اسمك الأول");input.reportValidity();input.setCustomValidity("");return}
        void vote(k);
      }}>
      <span aria-hidden="true">{icons[k]}</span>{answers[k]}
    </button>)}</div>
    {!isPreview&&!game.me&&<p className="note privacy"><LockKeyhole/>الأسماء بتظهر للكابتن واللي صوّتوا بس.</p>}
  </section>
}

function Roster({game}:{game:Game}) {
  const {voters,counts,match}=game;
  const options=match.blue===null ? voteOptions : archiveAnswers;
  if(!voters || !options.some(key=>counts[key]>0))return null;
  return <section className="roster">
    <h2>الحضور المؤكّد <span>{counts.yes} من {match.capacity}</span></h2>
    <progress aria-label="عدد الحاضرين" max={match.capacity} value={Math.min(counts.yes,match.capacity)}/>
    {options.map(key=>counts[key]>0&&<div key={key} className="voter-line">
      <b className={key}>{answers[key]} ({counts[key]})</b>
      <div>{voters.filter(v=>v.answer===key).map(v=><bdi key={v.name}>{v.name}</bdi>)}</div>
    </div>)}
  </section>
}

function Result({game,change,busy}:{game:Game;change:Mutation;busy:boolean}) {
  return <>
    <div className="score" aria-label="النتيجة النهائية">
      <h2>النتيجة النهائية</h2>
      <div className="team-color"><Shirt fill="#2763ff" stroke="#1649d7"/>الأزرق</div>
      <div className="goals"><b>{game.match.blue}</b><span>–</span><b>{game.match.white}</b></div>
      <div className="team-color"><Shirt fill="#fff" stroke="#92a6ca"/>الأبيض</div>
    </div>
    <div className="rating">
      {game.me&&<>
        <h2>قيّم الملعب</h2>
        <div>{[1,2,3,4,5].map(i=><button disabled={busy} key={i} aria-label={i+" من 5"} aria-pressed={i===game.me?.rating}
          onClick={()=>change("rate",{rating:i},"اتسجّل تقييمك").catch(()=>{})}>
          <Star size={31} fill={i<=(game.me?.rating??0)?"#ffc427":"none"} color={i<=(game.me?.rating??0)?"#efa902":"#a4afc4"}/></button>)}</div>
      </>}
      {game.ratings>0&&<p className="muted">متوسط التقييم {game.average} من 5</p>}
      {!game.me&&game.ratings===0&&<p className="muted">التقييم متاح للي صوّتوا في الماتش ده.</p>}
    </div>
  </>
}

function Records({id,select}:{id:string;select:(num:number)=>void}) {
  const [list,setList]=useState<Archive[]>([]);
  const [err,setErr]=useState("");
  const [more,setMore]=useState(false);
  const [loading,setLoading]=useState(true);
  const load=useCallback(async (before?:number)=>{
    setErr("");setLoading(true);
    try {
      const rows=await call<Archive[]>(id,"archive",{before});
      setList(l=>before?[...l,...rows]:rows);
      setMore(rows.length===20 && rows[rows.length-1].round>1);
    } catch(e){setErr(problem(e))}
    finally {setLoading(false)}
  },[id]);
  useEffect(()=>{void load()},[load]);
  return <div>
    {list.map(m=><button className="archive-item" key={m.round} onClick={()=>select(m.round)}>
      <img src={"./field-"+m.photo+".webp"} alt=""/>
      <div><b>{m.field}</b><small>{dayText(m.starts,m.zone)} · {hourText(m.starts,m.zone)}</small></div>
      <span>{m.blue===null?"التصويت مفتوح":m.blue+" – "+m.white}</span>
    </button>)}
    {err&&<p className="error">{err}</p>}
    {loading?<p className="note">جاري التحميل…</p>:(more||err)&&<button className="soft" onClick={()=>load(list[list.length-1]?.round)}>عرض المزيد</button>}
  </div>
}

function GameKey({id,manager,restored}:{id:string;manager:boolean;restored:()=>void}) {
  const [code,setCode]=useState(manager?localStorage.getItem(managerKey(id))??"":"");
  const [err,setErr]=useState("");
  async function restore(event:FormEvent) {
    event.preventDefault();
    try {
      const data=await call<Game>(id,"read",{admin:code.trim()});
      if(!data.manager) throw Error("الكود مش صحيح.");
      localStorage.setItem(managerKey(id),code.trim());restored();
    } catch {setErr("تعذّر استرجاع الإدارة. اتأكد من الكود والاتصال بالإنترنت.")}
  }
  return <form className="stack" onSubmit={restore}>
    <p>{manager?"احتفظ بالكود ده في مكان خاص. أي حد معاه الكود والرابط يقدر يدير مباريات الشلّة من أي جهاز.":"لو أنت الكابتن وغيّرت المتصفح، دخّل كود إدارة الشلّة."}</p>
    <input dir="ltr" aria-label="كود الإدارة" className="control code" value={code} readOnly={manager} required onChange={e=>setCode(e.target.value)} onFocus={e=>e.target.select()}/>
    {err&&<p role="status" className={manager?"note":"error"}>{err}</p>}
    {manager?<button className="primary" type="button" onClick={()=>void copy(code,()=>setErr("تم نسخ الكود. احتفظ بيه لنفسك."))}><Copy/>نسخ الكود الخاص</button>:
      <button className="primary">استرجاع الإدارة</button>}
  </form>
}

function Share({match,title,notify}:{match:Match;title:string;notify:(text:string)=>void}) {
  if(isPreview) return <a className="primary" href="?new">إنشاء مباراة مشتركة</a>;
  const url=gameLink(match.squad);
  const message=title+" ⚽\n"+match.field+" · "+dayText(match.starts,match.zone)+" · "+hourText(match.starts,match.zone)+"\n"+
    (match.blue===null?"مين جاي؟ صوّت باسمك هنا":"شوف النتيجة وقيّم الملعب");
  return <div className="share">
    <button className="primary" onClick={()=>void copy(url,()=>notify("تم نسخ رابط الشلّة"))}>
      <Copy/>نسخ الرابط
    </button>
    <a className="whatsapp" target="_blank" rel="noopener noreferrer" href={"https://wa.me/?text="+encodeURIComponent(message+"\n"+url)}><MessageCircle/>واتساب</a>
  </div>
}

export default function MatchPage({id}:{id:string}) {
  const [game,setGame]=useState<Game>();
  const [page,setPage]=useState<number>();
  const [panel,setPanel]=useState<Panel>(null);
  const [error,setError]=useState("");
  const [offline,setOffline]=useState(false);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const sequence=useRef(0);
  const lastRemembered=useRef(0);
  const timer=useRef<number>(0);
  function notify(msg:string) {
    setMessage(msg);window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>setMessage(""),3000);
  }
  const refresh=useCallback(async (silent=false)=>{
    const seq=++sequence.current;
    try {
      const data=await call<Game>(id,"read",{round:page});
      if(seq!==sequence.current)return;
      setGame(data);setOffline(false);
      if(!silent || !lastRemembered.current)setError("");
      if(!page && (!silent || data.match.round!==lastRemembered.current)){
        remember(data);
        lastRemembered.current=data.match.round;
      }
    } catch(e) {
      if(seq!==sequence.current)return;
      if(silent)setOffline(true);else setError(problem(e));
    }
  },[id,page]);
  useEffect(()=>{
    if(busy)return;
    void refresh(!!game);
    function poll(){if(!document.hidden) void refresh(true)}
    const interval=window.setInterval(poll,15000);
    document.addEventListener("visibilitychange",poll);
    return ()=>{sequence.current++;window.clearInterval(interval);document.removeEventListener("visibilitychange",poll)};
  },[refresh,busy]);
  function select(n?:number) {
    setError("");setPanel(null);
    if(page!==n){setGame(undefined);setPage(n)}else void refresh();
    window.scrollTo(0,0);
  }
  if(!game) return error?<section className="card content stack"><p className="error">{error}</p>
    <button className="soft" onClick={()=>refresh()}>حاول تاني</button><a className="primary" href="?mine">مبارياتي</a></section>:<div className="loader" role="status"/>;
  const {match,manager,title,latest}=game;
  const finished=match.blue!==null;
  const old=match.round!==latest;
  const zoneDiff=match.zone!==Intl.DateTimeFormat().resolvedOptions().timeZone;
  const change:Mutation=async(action,data,msg)=>{
    setBusy(true);setError("");
    try {
      await call(id,action,{round:match.round,...data});
      await refresh();setPanel(null);if(msg)notify(msg);
    } catch(e) {setError(problem(e));throw e}
    finally {setBusy(false)}
  };
  function score(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    void change("score",{blue:Number(data.get("blue")),white:Number(data.get("white"))},"اتحفظت النتيجة واتفتح تقييم الملعب").catch(()=>{});
  }
  if(panel==="next"&&manager&&finished&&!old) return <Booking previous={game} cancel={()=>setPanel(null)}/>;
  const close=()=>{setPanel(null);setError("")};
  const localZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const time=<span className="kickoff">
    <span><CalendarDays/>{dayText(match.starts,match.zone)}</span>
    <span><Clock3/>{hourText(match.starts,match.zone)}</span>
  </span>;
  const share=<Share match={match} title={title} notify={notify}/>;
  return <section className="card match-card">
    <Banner caption={time}>{match.field}</Banner>
    <div className="content stack">
      {isPreview&&<p className="note">دي معاينة قديمة على جهازك بس. <a href="?new">ابدأ مباراة مشتركة</a></p>}
      {title!=="ماتش الشلّة"&&<h2 className="team">{title}</h2>}
      {zoneDiff&&<p className="note">بتوقيت <bdi>{match.zone}</bdi>. عندك {dayText(match.starts,localZone)}، {hourText(match.starts,localZone)}.</p>}
      {old&&<button className="soft" onClick={()=>select()}>عرض آخر ماتش</button>}
      {offline&&<p className="error">تعذّر التحديث. هنحاول تاني تلقائيًا.</p>}
      {error&&panel!=="score"&&<p className="error" role="alert">{error}</p>}
      {finished?<Result busy={busy} game={game} change={change}/>:<>
        <Poll game={game} change={change} busy={busy} key={match.round}/>
        {!game.me&&<p className="banter">{jokes[match.joke]}</p>}
      </>}
      {finished&&manager&&!old&&<button className="primary" onClick={()=>setPanel("next")}><CalendarPlus/>موعد جديد بنفس الرابط</button>}
      <Roster game={game}/>
      {manager&&!finished&&<div className="manage">
        {share}
        <button className="text-btn" onClick={()=>setPanel("score")}><Trophy/>تسجيل النتيجة</button>
      </div>}
      <footer className="row between">
        <button className="text-btn" onClick={()=>setPanel("browse")}><History/>سجل المباريات</button>
        <button className="text-btn" onClick={()=>setPanel("more")}><Ellipsis/>المزيد</button>
      </footer>
    </div>
    {panel==="more"&&<Modal title="خيارات الشلّة" close={close}>
      <div className="stack">
        {!old&&share}
        {!isPreview&&!old&&typeof navigator.share==="function"&&<button className="soft" onClick={()=>navigator.share({title,url:gameLink(id)}).catch(()=>{})}><Share2/>مشاركة الرابط</button>}
        {!isPreview&&<button className="soft" onClick={()=>setPanel("key")}><KeyRound/>{manager?"كود الإدارة الخاص بي":"استرجاع إدارة الشلّة"}</button>}
        <p className="note">{isPreview?"بيانات المعاينة بتفضل في المتصفح ده.":"رابط الشلّة ثابت لكل المواعيد. احتفظ بكود الإدارة لنفسك."}</p>
      </div>
    </Modal>}
    {panel==="key"&&<Modal title="كود الإدارة" close={close}><GameKey id={id} manager={manager} restored={()=>{close();void refresh()}}/></Modal>}
    {panel==="browse"&&<Modal title="سجل المباريات" close={close}><Records id={id} select={n=>select(n===latest?undefined:n)}/></Modal>}
    {panel==="score"&&<Modal title="تسجيل النتيجة النهائية" close={close}>
      <form className="stack" onSubmit={score}>
        <p>اتأكد من النتيجة. بعد الحفظ التصويت هيتقفل.</p>
        <div className="two">
          <label>الفريق الأزرق<input name="blue" required type="number" className="control" min={0} max={99} inputMode="numeric"/></label>
          <label>الفريق الأبيض<input name="white" required type="number" className="control" min={0} max={99} inputMode="numeric"/></label>
        </div>
        {error&&<p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}><Trophy/>حفظ النتيجة</button>
      </form>
    </Modal>}
    {message&&<div className="toast" role="status">{message}</div>}
  </section>
}

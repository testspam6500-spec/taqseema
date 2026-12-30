import { useState, type FormEvent, type MouseEvent } from "react";
import { CalendarDays, CalendarPlus, ChevronDown, Clock3, Link2, MapPin, Shuffle, SlidersHorizontal } from "lucide-react";
import { call, isPreview, managerKey, problem, readRecent } from "./client";
import { dayText, fields, hourText, jokes, localDay, plusDays, type Game } from "./shared";
import { Banner } from "./design";

const sizes=[4,6,8,10,12,14,16,18,20,22];
const defaultTitle="ماتش الشلّة";

function openPicker(event:MouseEvent<HTMLInputElement>){
  try { event.currentTarget.showPicker?.() } catch { /* Native controls still handle taps. */ }
}

export default function Booking({previous,cancel}:{previous?:Game;cancel?:()=>void}) {
  const [today]=useState(()=>plusDays(new Date(),0));
  const prior=previous?.match;
  const [date,setDate]=useState(localDay(plusDays(today,1)));
  const [time,setTime]=useState(prior?new Date(prior.starts).toTimeString().slice(0,5):"20:00");
  const [field,setField]=useState(prior?.field??"");
  const [capacity,setCapacity]=useState(prior?.capacity??10);
  const [title,setTitle]=useState(previous?.title??"");
  const [joke,setJoke]=useState(prior?(prior.joke+1)%jokes.length:0);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [choices]=useState(()=>Array.from(new Set([...readRecent().map(r=>r.field),...fields])));
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const start=new Date(date+"T"+time);
  const max=localDay(plusDays(today,365));

  async function save(event:FormEvent) {
    event.preventDefault();
    if(busy) return;
    if(!field.trim()) return setError("اكتب اسم الملعب.");
    if(!Number.isFinite(+start)||+start<=Date.now()) return setError("المعاد ده فات. اختار وقت جاي يا كابتن.");
    if(start.toTimeString().slice(0,5)!==time) return setError("الساعة هتتغيّر في الوقت ده. اختار وقت تاني.");
    const photo=fields.indexOf(field.trim());
    const draft={field:field.trim(),photo:photo<0?3:photo,capacity,starts:+start,zone,joke};
    setBusy(true);setError("");
    try {
      const id=prior?.squad??crypto.randomUUID();
      if(prior) {
        await call(id,"next",{round:prior.round,draft});
      } else {
        if(!isPreview) localStorage.setItem(managerKey(id),crypto.randomUUID());
        await call(id,"create",{title:title.trim()||defaultTitle,draft});
      }
      location.replace("?g="+id);
    } catch(e) {setError(problem(e));setBusy(false)}
  }

  return <section className="card booking-card">
    <Banner caption={prior?"نفس الرابط، وتصويت جديد.":"حدّد الموعد وشارك الرابط."}>
      {prior?<>موعد <em>جديد</em></>:<>مين نازل <em>كورة؟</em></>}
    </Banner>
    <form className="content stack booking" onSubmit={save}>
      <label>اسم الملعب
        <div className="field-input">
          <MapPin/>
          <input className="control" list="fields" placeholder="اكتب اسم الملعب أو اختاره" required maxLength={55} value={field} onChange={e=>setField(e.target.value)}/>
          <ChevronDown className="field-chevron" aria-hidden="true"/>
          <datalist id="fields">{choices.map(v=><option value={v} key={v}/>)}</datalist>
        </div>
      </label>
      <div className="when">
        <label>اليوم والتاريخ
          <div className="picker control">
            <span aria-hidden="true"><CalendarDays/>{date?dayText(+new Date(date+"T12:00"),zone):"اختار اليوم"}</span>
            <input aria-label="اليوم والتاريخ" type="date" min={localDay(today)} max={max} required value={date} onClick={openPicker} onChange={e=>setDate(e.target.value)}/>
          </div>
        </label>
        <label>الساعة
          <div className="picker control">
            <span aria-hidden="true"><Clock3/>{time?hourText(+new Date(localDay(today)+"T"+time+"Z"),"UTC"):"اختار الوقت"}</span>
            <input aria-label="الساعة" type="time" required value={time} dir="ltr" onClick={openPicker} onChange={e=>setTime(e.target.value)}/>
          </div>
        </label>
      </div>
      <details className="extra">
        <summary><SlidersHorizontal/>خيارات إضافية<span>{capacity} {capacity<=10?"لاعبين":"لاعب"}</span><ChevronDown/></summary>
        <div className="stack">
          <label>عدد اللاعبين
            <div className="select"><select className="control" value={capacity} onChange={e=>setCapacity(+e.target.value)}>
              {sizes.map(n=><option key={n} value={n}>{n} {n<=10?"لاعبين":"لاعب"} ({n/2} ضد {n/2})</option>)}
            </select><ChevronDown size={18}/></div>
          </label>
          {!prior&&<label>اسم الشلّة<input value={title} maxLength={32} className="control" placeholder={defaultTitle} onChange={e=>setTitle(e.target.value)}/></label>}
          <div className="row between joke"><span>{jokes[joke]}</span><button type="button" className="text-btn" onClick={()=>setJoke((joke+1)%jokes.length)}><Shuffle/>غيّر الإفيه</button></div>
        </div>
      </details>
      {error&&<div role="alert" className="error">{error}</div>}
      <button className="primary" disabled={busy}>{prior?<CalendarPlus/>:<Link2/>}{busy?"جاري الحفظ…":prior?"تجديد الموعد بنفس الرابط":"إنشاء رابط التصويت"}</button>
      {prior?<button type="button" className="text-btn center" onClick={cancel}>إلغاء</button>:
        <p className="note">الرابط لتنسيق الماتش. أكّد الحجز مع الملعب بنفسك.</p>}
    </form>
  </section>
}

import { useState } from "react";
import { CalendarDays, Plus, Monitor } from "lucide-react";
import { isPreview, readRecent } from "./client";
import { dayText, hourText } from "./shared";
import Booking from "./booking";
import MatchPage from "./match";

function Recent() {
  const recent=readRecent();
  return <section className="card content stack recent">
    <h1>مبارياتي</h1>
    {recent.length===0?<p className="muted">لسّه مفيش مباريات على الجهاز ده.</p>:
      recent.map(item=><a className="archive-item" key={item.id} href={"?g="+item.id}>
        <img src={"./field-"+item.photo+".webp"} alt=""/>
        <div><b>{item.field}</b><small>{item.title} · {dayText(item.starts,item.zone)} · {hourText(item.starts,item.zone)}</small></div>
      </a>)}
    <a href="?new" className="primary"><Plus/>إنشاء رابط لشلة جديدة</a>
  </section>
}

function route() {
  const params=new URLSearchParams(location.search);
  const recent=params.has("mine");
  let squad=params.get("g");
  // Returning players can go straight back to their last invitation.
  if(!squad&&!recent&&!params.has("new")){
    squad=readRecent()[0]?.id??null;
    if(squad) history.replaceState(null,"","?g="+encodeURIComponent(squad));
  }
  return {squad,recent};
}

export default function Home() {
  const [{squad,recent}]=useState(route);
  return <div className="wrap">
    <header className="bar row between">
      <a href="./" className="logo"><img src="./favicon.svg" width="45" height="38" alt=""/>تقسيمة</a>
      {!recent&&<a className="history-link" href="?mine"><CalendarDays size={19}/>مبارياتي</a>}
    </header>
    <main>{squad?<MatchPage id={squad}/>:recent?<Recent/>:<Booking/>}</main>
    {isPreview&&!squad&&<p className="preview-note"><Monitor/>معاينة تفاعلية · التصويت على جهازك فقط</p>}
  </div>
}

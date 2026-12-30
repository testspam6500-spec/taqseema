import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog aria-label={title} ref={ref} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="dialog-body">
      <div className="row between"><h2>{title}</h2><button className="icon-btn" aria-label="إغلاق" onClick={close} type="button"><X/></button></div>
      {children}
    </div>
  </dialog>
}

export function Banner({children,caption}:{children:ReactNode;caption:ReactNode}) {
  return <div className="banner">
    <h1 dir="auto">{children}</h1>
    <p>{caption}</p>
  </div>
}

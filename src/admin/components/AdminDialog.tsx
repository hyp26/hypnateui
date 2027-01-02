import React,{useEffect,useRef} from 'react';
export default function AdminDialog({title,onClose,busy=false,children}:{title:string;onClose:()=>void;busy?:boolean;children:React.ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
  return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!busy)onClose();}} aria-label={title} style={{border:'1px solid #dbe4eb',borderRadius:14,padding:24,width:'min(560px, 92vw)',maxHeight:'85vh',overflow:'auto',color:'#263547',background:'white'}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:16,alignItems:'center',marginBottom:16}}><h2 style={{fontSize:20,fontWeight:700}}>{title}</h2><button type="button" aria-label="Close dialog" disabled={busy} onClick={onClose}>✕</button></div>
    <div style={{display:'grid',gap:12}}>{children}</div>
  </dialog>;
}

import React, { useEffect, useState, useRef } from "react";
import { Bot, UserRound } from "lucide-react";
import api from "../../lib/api";

type Override="DEFAULT"|"MANUAL"|"AI";
type Control={available:boolean;mode:"MANUAL"|"AI"|"HYBRID";override:Override};
export function SalesConversationControl({conversationId,refreshKey}:{conversationId:number;refreshKey?:string}) {
  const [data,setData]=useState<Control|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const request=useRef(0);
  useEffect(()=>{
    const seq=++request.current;
    setError("");
    api.get(`/api/sales-automation/conversations/${conversationId}`).then(res=>{
      if(seq===request.current)setData(res.data);
    }).catch(()=>{if(seq===request.current)setData(null);});
    return ()=>{request.current++;};
  },[conversationId,refreshKey]);
  const change=async(override:Override)=>{
    const seq=++request.current;
    setBusy(true);setError("");
    try{
      const res=await api.patch(`/api/sales-automation/conversations/${conversationId}`,{override});
      if(seq===request.current)setData(res.data);
    }catch(err:any){
      if(seq===request.current)setError(typeof err?.response?.data?.message==="string"?err.response.data.message:"Couldn't change automation assignment.");
    }finally{setBusy(false);}
  };
  if(!data?.available||data.mode==="MANUAL")return null;
  const manual=data.override==="MANUAL";
  const ai=data.override==="AI"||(!manual&&data.mode==="AI");
  const button:React.CSSProperties={border:"1px solid #cbd5e1",background:"white",borderRadius:8,padding:"6px 10px",fontSize:12,fontWeight:600,color:"#0f172a",cursor:"pointer"};
  return <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:8,padding:"8px 14px",background:"#f0fdfa",borderBottom:"1px solid #ccfbf1"}}>
    {manual?<UserRound size={15} color="#0d9488"/>:<Bot size={15} color="#0d9488"/>}
    <strong style={{fontSize:12,color:"#115e59",marginRight:"auto"}}>{manual?"You’re in control":ai?"AI assigned":"Hybrid automation"}</strong>
    {!manual&&<button type="button" style={button} disabled={busy} onClick={()=>change("MANUAL")}>Take over</button>}
    {!ai&&<button type="button" style={{...button,background:"#0d9488",color:"white",borderColor:"#0d9488"}} disabled={busy} onClick={()=>change("AI")}>Assign to AI</button>}
    {data.override!=="DEFAULT"&&<button type="button" style={button} disabled={busy} onClick={()=>change("DEFAULT")}>Resume {data.mode==="HYBRID"?"hybrid":"AI"}</button>}
    {error&&<span role="alert" style={{flexBasis:"100%",color:"#b91c1c",fontSize:12}}>{error}</span>}
  </div>;
}

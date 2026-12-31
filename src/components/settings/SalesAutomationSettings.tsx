import React, { useEffect, useState } from "react";
import { Bot, UserRound, UsersRound, ShieldCheck } from "lucide-react";
import api from "../../lib/api";

type Mode = "MANUAL"|"AI"|"HYBRID";
type Settings = {available:boolean;mode:Mode;delayMinutes:2|5|10;dailyLimit:number};
const modes = [
  {id:"MANUAL" as const,title:"Manual",icon:UserRound,description:"You handle every customer conversation. AI never sends automatic replies."},
  {id:"AI" as const,title:"AI sales agent",icon:Bot,description:"AI replies to new text enquiries, recommends your catalogue items and shares product photos. You can take over at any time."},
  {id:"HYBRID" as const,title:"Hybrid",icon:UsersRound,description:"You reply first. If you don't respond within your selected timeout, AI can help. You can also assign an individual chat to AI."},
];
export function SalesAutomationSettings() {
  const [settings,setSettings]=useState<Settings|null>(null);
  const [mode,setMode]=useState<Mode>("MANUAL");
  const [delay,setDelay]=useState<2|5|10>(5);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  const [busy,setBusy]=useState(true);
  useEffect(()=>{
    let active=true;
    api.get("/api/sales-automation").then(({data})=>{
      if(active){setSettings(data);setMode(data.mode);setDelay(data.delayMinutes);}
    }).catch(()=>{if(active)setError("Sales automation settings are currently unavailable.");}).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[]);
  const save=async()=>{
    setBusy(true);setError("");setSaved(false);
    try{
      const {data}=await api.put("/api/sales-automation",{mode,delayMinutes:delay});
      setSettings(data);setMode(data.mode);setDelay(data.delayMinutes);setSaved(true);
    }catch(err:any){setError(typeof err?.response?.data?.message==="string"?err.response.data.message:"Could not save automation settings.");}
    finally{setBusy(false);}
  };
  return <section aria-label="Sales automation" style={{display:"grid",gap:20}}>
    <div><h2 style={{fontSize:18,fontWeight:800,color:"#0f172a",margin:"0 0 4px"}}>Sales Automation</h2>
      <p style={{fontSize:13,color:"#64748b",margin:0}}>Choose how you and your AI sales agent respond to customers.</p></div>
    {!settings && busy && <p role="status">Loading settings…</p>}
    {error && <p role="alert" style={{color:"#b91c1c",background:"#fef2f2",padding:12,borderRadius:10}}>{error}</p>}
    {settings && <>
      {!settings.available && <div role="status" style={{padding:14,background:"#fff7ed",border:"1px solid #fed7aa",borderRadius:12,color:"#9a3412",fontSize:13}}>AI automation is available to selected pilot accounts only. Manual conversations remain available.</div>}
      <fieldset disabled={busy} style={{border:0,padding:0,margin:0,display:"grid",gap:12}}>
        <legend style={{fontSize:13,fontWeight:700,marginBottom:12}}>Conversation mode</legend>
        {modes.map(item=>{
          const disabled=!settings.available&&item.id!=="MANUAL";
          return <label key={item.id} style={{display:"flex",alignItems:"flex-start",gap:12,padding:16,border:"1.5px solid "+(mode===item.id?"#0d9488":"#e2e8f0"),borderRadius:14,background:mode===item.id?"#f0fdfa":"white",opacity:disabled ? .65 : 1,cursor:disabled?"not-allowed":"pointer"}}>
            <input type="radio" name="sales-mode" value={item.id} checked={mode===item.id} disabled={disabled} onChange={()=>{setMode(item.id);setSaved(false);}} style={{accentColor:"#0d9488",marginTop:5}}/>
            <item.icon size={21} color="#0d9488" style={{flexShrink:0}}/>
            <span><strong style={{fontSize:14,color:"#0f172a",display:"block",marginBottom:5}}>{item.title}</strong><span style={{color:"#475569",fontSize:13,lineHeight:1.5}}>{item.description}</span></span>
          </label>;
        })}
      </fieldset>
      {mode==="HYBRID"&&<label style={{display:"grid",gap:8,fontSize:13,fontWeight:600,color:"#334155"}}>Wait before AI replies
        <select value={delay} disabled={busy||!settings.available} onChange={e=>{setDelay(Number(e.target.value) as 2|5|10);setSaved(false);}} style={{border:"1px solid #cbd5e1",borderRadius:9,padding:10,maxWidth:220,background:"white",color:"#0f172a"}}>
          <option value={2}>2 minutes</option><option value={5}>5 minutes</option><option value={10}>10 minutes</option>
        </select>
      </label>}
      <div style={{background:"#f8fafc",borderRadius:12,border:"1px solid #e2e8f0",padding:16,display:"flex",gap:10}}>
        <ShieldCheck size={20} color="#0d9488" style={{flexShrink:0}}/>
        <div style={{fontSize:13,lineHeight:1.6,color:"#475569"}}><strong style={{color:"#0f172a"}}>Pilot safety controls</strong><br/>Up to {settings.dailyLimit} AI attempts per day. AI uses your catalogue and identifies itself. Orders, discounts, payments and uncertain requests go to your team. Sending a manual reply pauses AI for that conversation.</div>
      </div>
      <div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <button onClick={save} disabled={busy||(!settings.available&&mode!=="MANUAL")} style={{border:0,borderRadius:10,padding:"12px 18px",color:"white",background:"#0d9488",fontWeight:700,cursor:busy?"wait":"pointer",opacity:busy ? .7 : 1}}>{busy?"Saving…":"Save settings"}</button>
        {saved&&<span role="status" style={{color:"#166534",fontSize:13}}>Settings saved.</span>}
      </div>
    </>}
  </section>;
}

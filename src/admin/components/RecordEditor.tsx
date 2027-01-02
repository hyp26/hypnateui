import React,{useState} from 'react';
import AdminDialog from './AdminDialog';
import {getApiErrorMessage} from '../lib/adminApi';
export type Field={name:string;label:string;value?:string;type?:'text'|'textarea'|'number'|'select'|'checkbox';options?:string[];required?:boolean};
export default function RecordEditor({title,fields,onSave,onClose,onDelete}:{title:string;fields:Field[];onSave:(v:Record<string,string>)=>Promise<unknown>;onClose:()=>void;onDelete?:()=>Promise<unknown>}){
 const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(fields.map(f=>[f.name,f.value??''])));
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const run=async(fn:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await fn();onClose();}catch(e){setError(getApiErrorMessage(e));}finally{setBusy(false);}};
 const style={width:'100%',border:'1px solid #cbd5e1',borderRadius:6,padding:8};
 return <AdminDialog title={title} onClose={onClose} busy={busy}><form style={{display:'grid',gap:12}} onSubmit={e=>{e.preventDefault();void run(()=>onSave(values));}}>
 {fields.map(f=><label key={f.name} style={{display:'grid',gap:4}}>{f.label}
 {f.type==='textarea'?<textarea style={style} rows={5} required={f.required} value={values[f.name]} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}/>:f.type==='select'?<select style={style} value={values[f.name]} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}>{f.options?.map(o=><option key={o} value={o}>{o}</option>)}</select>:f.type==='checkbox'?<input type="checkbox" checked={values[f.name]==='true'} onChange={e=>setValues(v=>({...v,[f.name]:String(e.target.checked)}))}/>:<input style={style} type={f.type??'text'} required={f.required} min={f.type==='number'?0:undefined} value={values[f.name]} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}/>}</label>)}
 {error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
 <div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button className="sellers-primary-button" type="submit" disabled={busy}>{busy?'Saving…':'Save'}</button>{onDelete&&<button type="button" className="sellers-danger-button" disabled={busy} onClick={()=>{if(window.confirm("Permanently delete this record?"))void run(onDelete);}}>Delete</button>}</div>
 </form></AdminDialog>;
}

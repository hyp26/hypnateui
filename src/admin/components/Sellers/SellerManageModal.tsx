import React,{useState} from 'react';
import type {Seller} from '../../types';
import {adminSellersApi,getApiErrorMessage} from '../../lib/adminApi';
import AdminDialog from '../AdminDialog';
export default function SellerManageModal({seller,role,onClose,onSuccess}:{seller:Seller;role:string;onClose:()=>void;onSuccess:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState<string>(seller.status==='TRIALING'?'ACTIVE':seller.status);
  const [allowed,setAllowed]=useState(seller.salesAutomationAllowed===true);
  const [mode,setMode]=useState(seller.salesAutomationMode??'MANUAL');
  const [global,setGlobal]=useState(seller.salesAutomationGlobalEnabled===true);
  const canEdit=role==='SUPER_ADMIN'||role==='ADMIN';
  const changeAI=async()=>{
    if(!window.confirm(allowed?'Revoke AI permission and return this seller to Manual mode?':'Grant pilot permission? The seller must opt in themselves.'))return;
    setBusy(true);setError('');
    try{const result=await adminSellersApi.updateSalesAutomation(seller.id,!allowed);setAllowed(result.allowed);setMode(result.mode);setGlobal(result.globalEnabled);onSuccess();}
    catch(e){setError(getApiErrorMessage(e));}finally{setBusy(false);}
  };
  const changeStatus=async()=>{
    if(!window.confirm('Change this seller’s account status?'))return;
    setBusy(true);setError('');
    try{await adminSellersApi.updateStatus(seller.id,status);onSuccess();onClose();}
    catch(e){setError(getApiErrorMessage(e));}finally{setBusy(false);}
  };
  return <AdminDialog title={seller.businessName} onClose={onClose} busy={busy}>
    <p>Seller ID: {seller.id} · {seller.email}</p>
    <p>Plan: {seller.plan} · Access: {seller.accessSource??'None'}</p>
    <p>Products: {seller.totalProducts} · Orders: {seller.totalOrders}</p>
    <hr/>
    <h3>AI sales automation</h3>
    <p>Permission: <strong>{allowed?'Granted':'Not granted'}</strong> · Mode: {mode}</p>
    {!global&&<p role="status">Global AI switch is off on the server. Permission can be saved, but automation cannot run yet.</p>}
    {role==='SUPER_ADMIN'&&<button type="button" className="sellers-primary-button" disabled={busy} onClick={changeAI}>{allowed?'Revoke AI permission':'Grant AI permission'}</button>}
    <hr/>
    {canEdit&&<><label>Account status <select value={status} onChange={e=>setStatus(e.target.value)} disabled={busy}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="SUSPENDED">Suspended</option></select></label><button type="button" className="sellers-secondary-button" disabled={busy} onClick={changeStatus}>Save status</button></>}
    {error&&<p role="alert" style={{color:'#b91c1c'}}>{error}</p>}
  </AdminDialog>;
}

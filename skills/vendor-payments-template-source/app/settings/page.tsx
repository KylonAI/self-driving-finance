"use client";
import {useState} from "react";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {VendorFrame} from "@/components/vendor-frame";
import {queryKeys} from "@/lib/query-keys";
import {readApi} from "@/lib/vendor/client";
import {money} from "@/lib/payments/schema";
import type {ApprovalSettings} from "@/lib/payments/approval-rules";

type Answer={settings:ApprovalSettings;can_edit:boolean;people:{id:string;name:string}[]};

export default function SettingsPage(){
 const query=useQuery({queryKey:queryKeys.approvalSettings(),queryFn:()=>readApi<Answer>("/api/settings/approval")});
 return <VendorFrame internal section="settings">
  <div className="intro"><div className="eyebrow">Internal</div><h1>Approval settings</h1><p className="muted">Who can approve a payment, and from what amount it takes two of them. Agents cannot change this once it is set.</p></div>
  {query.isPending?<div className="skeleton"/>:query.error?<div className="error" role="alert">{query.error.message}</div>:<SettingsForm key={query.data.settings.version} data={query.data}/>}
 </VendorFrame>;
}

function SettingsForm({data}:{data:Answer}){
 const client=useQueryClient();
 const {settings,can_edit:canEdit}=data;
 const [limit,setLimit]=useState(String(settings.two_approvals_from_usd));
 const [chosen,setChosen]=useState<string[]>(Object.keys(settings.approvers));
 const save=useMutation({
  mutationFn:()=>readApi<Answer>("/api/settings/approval",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({expected_version:settings.version,two_approvals_from_usd:Number(limit),approver_ids:chosen})}),
  onSuccess:next=>{client.setQueryData(queryKeys.approvalSettings(),next);void client.invalidateQueries({queryKey:queryKeys.me()});void client.invalidateQueries({queryKey:["payments"]});},
 });
 // Someone who approved here earlier but left the Room is still listed, so they can be removed.
 const people=[...data.people,...Object.entries(settings.approvers).filter(([id])=>!data.people.some(p=>p.id===id)).map(([id,name])=>({id,name:`${name} (not in this Room)`}))];
 return <section className="section"><form onSubmit={e=>{e.preventDefault();if(!save.isPending)save.mutate();}}>
  {!settings.configured&&<div className="callout"><strong>Nobody can approve payments yet</strong><p>Choose the approvers and save.</p></div>}
  <fieldset disabled={!canEdit||save.isPending} style={{border:0,padding:0,margin:0}}>
   <legend className="help" style={{marginBottom:8}}>Approvers</legend>
   {people.map(p=><label key={p.id} style={{display:"flex",gap:8,alignItems:"center",padding:"6px 0"}}><input type="checkbox" checked={chosen.includes(p.id)} onChange={e=>setChosen(e.target.checked?[...chosen,p.id]:chosen.filter(id=>id!==p.id))}/>{p.name}</label>)}
   <label className="field" style={{marginTop:16,maxWidth:280}}>Two approvals from (USD)<input className="control" type="number" inputMode="decimal" min={0} max={1000000} step="0.01" required value={limit} onChange={e=>setLimit(e.target.value)}/></label>
   {chosen.length===1&&<p className="help">With one approver, payments of {money(limit||"0","USD")} or more cannot be approved. Add a second person.</p>}
  </fieldset>
  {canEdit?<div className="actions" style={{marginTop:16}}><Button type="submit" disabled={!chosen.length||limit===""||save.isPending}>{save.isPending?"Saving…":"Save"}</Button>{save.isSuccess&&<span className="help" role="status">Saved</span>}</div>:<p className="help">Only a current approver can change these.</p>}
  {save.error&&<div className="error" role="alert">{save.error.message}</div>}
 </form></section>;
}

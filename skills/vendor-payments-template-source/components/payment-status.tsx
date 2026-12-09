import {progressIndex,progressSteps,statusHelp,statusLabels,type PaymentStatus} from "@/lib/payments/schema";
export function StatusBadge({status,title}:{status:PaymentStatus;title?:string|null}){
 return <span className={`status status-${status}`} title={title||statusHelp[status]}>{statusLabels[status]}</span>;
}
export function PaymentProgress({status,settled=false}:{status:PaymentStatus;settled?:boolean}){
 if(status==="closed") return <p className="help">Closed without a payment.</p>;
 const at=status==="paid"&&settled?4:progressIndex(status);
 const flag=status==="needs_info"?"Needs info":status==="failed"?"Failed":status==="awaiting_approval"?"Awaiting approval":status==="paid"&&!settled?"No evidence yet":null;
 return <ol className="steps" aria-label={`Progress: ${statusLabels[status]}`}>{progressSteps.map((label,i)=><li key={label} className={i<=at?(status==="failed"&&i===at?"step failed":"step done"):i===at+1&&flag?"step pending":"step"}><span>{label}</span>{i===at+1&&flag&&<small>{flag}</small>}{i===at&&status==="failed"&&<small>Failed</small>}</li>)}</ol>;
}

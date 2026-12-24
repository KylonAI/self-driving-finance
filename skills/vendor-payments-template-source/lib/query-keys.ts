export const queryKeys = {
 workspaceMembers: () => ["workspace","members"] as const,
 inbox: (status:string) => ["vendor-inbox",status] as const,
 submission: (id:string) => ["vendor-submission",id] as const,
 payments: (view:string, q:string, filters:string="") => ["payments","list",view,q,filters] as const,
 submissionPayments: (submissionId:string) => ["payments","submission",submissionId] as const,
 dashboard: () => ["payments","dashboard"] as const,
 payment: (id:string) => ["payments","detail",id] as const,
 me: () => ["me"] as const,
 approvalSettings: () => ["settings","approval"] as const,
};

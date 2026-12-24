"use client";
import {useQuery} from "@tanstack/react-query";
import {queryKeys} from "@/lib/query-keys";
import {readApi} from "@/lib/vendor/client";
import type {Place,Viewer} from "@/lib/payments/schema";
// Who is looking: in the vendor-payment Room (sees every request) or not (sees their own).
export function useViewer(){return useQuery({queryKey:queryKeys.me(),queryFn:()=>readApi<{viewer:Viewer;place:Place}>("/api/me"),staleTime:60000});}

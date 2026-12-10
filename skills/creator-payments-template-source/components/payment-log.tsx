"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Entry = { id: string; occurred_at: string; room: string | null; actor: string | null; body: string; link: string | null };

function stamp(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" });
}

export function PaymentLog({ handle, legacyNote }: { handle: string; legacyNote?: string }) {
  const qc = useQueryClient();
  const key = ["team", "payment_log", handle.toLowerCase()];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const res = await fetch(`/api/team/log?handle=${encodeURIComponent(handle)}`);
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()) as { entries: Entry[] }).entries;
    },
  });
  const [text, setText] = useState("");
  const add = useMutation({
    mutationFn: async (body: string) => {
      const res = await fetch("/api/team/log", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ handle, body }) });
      if (!res.ok) throw new Error(String(res.status));
    },
    onSuccess: () => { setText(""); qc.invalidateQueries({ queryKey: key }); },
    onError: () => toast.error("Could not add to the log"),
  });
  const entries = data ?? [];

  return (
    <section className="rounded-[10px] border border-[color:var(--line-soft)] bg-white">
      <div className="flex items-baseline justify-between border-b border-[color:var(--line-soft)] px-5 py-3">
        <h2 className="text-label-md">Log</h2>
        <span className="text-body-sm text-muted-foreground">{entries.length} entries · oldest first</span>
      </div>
      {isLoading ? (
        <p className="px-5 py-4 text-body-sm text-muted-foreground">Loading…</p>
      ) : (
        <ol className="divide-y divide-[color:var(--line-soft)]">
          {legacyNote ? (
            <li className="grid gap-1 px-5 py-3">
              <div className="text-[12px] text-muted-foreground">Earlier note</div>
              <p className="whitespace-pre-wrap text-body-sm">{legacyNote}</p>
            </li>
          ) : null}
          {entries.map((e) => (
            <li key={e.id} className="grid gap-1 px-5 py-3">
              <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-muted-foreground">
                <span className="font-mono text-[#0d0c0b]">{stamp(e.occurred_at)}</span>
                {e.room ? <span>· {e.room}</span> : null}
                {e.actor ? <span>· {e.actor}</span> : null}
                {e.link ? (
                  <a href={e.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[#3a4a4e] hover:underline">
                    · open <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </div>
              <p className="whitespace-pre-wrap text-body-sm">{e.body}</p>
            </li>
          ))}
          {!entries.length && !legacyNote ? <li className="px-5 py-4 text-body-sm text-muted-foreground">Nothing logged yet.</li> : null}
        </ol>
      )}
      <form
        className="grid gap-2 border-t border-[color:var(--line-soft)] px-5 py-4"
        onSubmit={(ev) => { ev.preventDefault(); if (text.trim()) add.mutate(text.trim()); }}
      >
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add what happened. Time is stamped automatically." />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={!text.trim() || add.isPending}>Add to log</Button>
        </div>
      </form>
    </section>
  );
}

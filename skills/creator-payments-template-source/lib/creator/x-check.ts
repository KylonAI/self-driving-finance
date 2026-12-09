import "server-only";

// Confirms an X post is live and reads who posted it and what it quotes, from
// X's public embed endpoint (the same one embedded tweets use). No auth needed.

export const LAUNCH_POST_IDS = new Set<string>((process.env.LAUNCH_POST_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));

export type XCheckState = "live" | "not_found" | "not_x" | "error";

export interface XCheck {
  state: XCheckState;
  status_id: string | null;
  url_handle: string | null;
  author: string | null;
  posted_at: string | null;
  quoted_id: string | null;
  quoted_author: string | null;
  likes: number | null;
  text: string | null;
}

const cache = new Map<string, { at: number; value: XCheck }>();
const TTL_MS = 5 * 60_000;

export function parseXStatusUrl(url: string): { handle: string; id: string } | null {
  const m = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})/i.exec(url.trim());
  return m ? { handle: m[1], id: m[2] } : null;
}

function embedToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(6 ** 2).replace(/(0+|\.)/g, "");
}

export async function checkXPost(url: string, fresh = false): Promise<XCheck> {
  const parsed = parseXStatusUrl(url);
  const empty: XCheck = {
    state: "not_x", status_id: null, url_handle: null, author: null, posted_at: null,
    quoted_id: null, quoted_author: null, likes: null, text: null,
  };
  if (!parsed) return empty;
  const hit = cache.get(parsed.id);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const base: XCheck = { ...empty, status_id: parsed.id, url_handle: parsed.handle };
  let value: XCheck;
  try {
    const res = await fetch(
      `https://cdn.syndication.twimg.com/tweet-result?id=${parsed.id}&token=${embedToken(parsed.id)}&lang=en`,
      { headers: { accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(8000) },
    );
    if (res.status === 404) {
      value = { ...base, state: "not_found" };
    } else if (!res.ok) {
      value = { ...base, state: "error" };
    } else {
      const body = (await res.json().catch(() => null)) as null | {
        __typename?: string;
        created_at?: string;
        favorite_count?: number;
        text?: string;
        user?: { screen_name?: string };
        quoted_tweet?: { id_str?: string; user?: { screen_name?: string } };
      };
      if (!body || body.__typename === "TweetTombstone" || !body.user?.screen_name) {
        value = { ...base, state: "not_found" };
      } else {
        value = {
          ...base,
          state: "live",
          author: body.user.screen_name,
          posted_at: body.created_at ? new Date(body.created_at).toISOString() : null,
          quoted_id: body.quoted_tweet?.id_str ?? null,
          quoted_author: body.quoted_tweet?.user?.screen_name ?? null,
          likes: typeof body.favorite_count === "number" ? body.favorite_count : null,
          text: body.text ?? null,
        };
      }
    }
  } catch {
    value = { ...base, state: "error" };
  }
  if (value.state !== "error") cache.set(parsed.id, { at: Date.now(), value });
  return value;
}

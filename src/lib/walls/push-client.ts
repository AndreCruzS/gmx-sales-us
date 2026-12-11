"use client";

// Turning notifications on and off for THIS device (a browser, or a phone with
// Maximo on its home screen). The browser hands over an address to push to;
// the database keeps it as this person's. Nothing is asked of the browser
// until the person presses "Turn on": a permission asked unprompted is the
// one browsers learn to refuse.

import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * unsupported: this browser cannot (an iPhone outside the home-screen app, a
 * dev build with no service worker, no key set) · blocked: the person refused
 * in the browser's settings · off · on.
 */
export type PushState = "unsupported" | "blocked" | "off" | "on";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  if (typeof window === "undefined" || !("PushManager" in window) || typeof Notification === "undefined") return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64url.length / 4) * 4, "=");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export async function pushState(): Promise<PushState> {
  if (!KEY) return "unsupported";
  const reg = await registration();
  if (!reg) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function keep(sub: PushSubscription) {
  const json = sub.toJSON();
  return getSupabaseBrowserClient().rpc("wall_push_subscribe", {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_user_agent: navigator.userAgent,
  });
}

/** Asks the browser (the person sees its question) and keeps the device. */
export async function turnPushOn(): Promise<PushState> {
  const reg = await registration();
  if (!reg || !KEY) return "unsupported";
  const answer = await Notification.requestPermission();
  if (answer === "denied") return "blocked";
  if (answer !== "granted") return "off";
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) }));
  const { error } = await keep(sub);
  if (error) throw new Error(error.message);
  return "on";
}

export async function turnPushOff(): Promise<PushState> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return "off";
  const { error } = await getSupabaseBrowserClient().rpc("wall_push_unsubscribe", { p_endpoint: sub.endpoint });
  if (error) throw new Error(error.message);
  await sub.unsubscribe();
  return "off";
}

/**
 * A device already on says so again, quietly: the same browser may now be
 * signed in as somebody else, and its address must follow the person.
 */
export async function refreshPush(): Promise<void> {
  if (!KEY) return;
  const reg = await registration();
  if (!reg || Notification.permission !== "granted") return;
  const sub = await reg.pushManager.getSubscription();
  if (sub) await keep(sub);
}

/** After a message that calls people is kept: ask the server to notify their devices. */
export function askChatPush(messageId: string): void {
  void fetch("/api/walls/chat-push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messageId }),
    keepalive: true,
  }).catch(() => {});
}

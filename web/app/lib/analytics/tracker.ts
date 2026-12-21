import {
  FORM_FIELDS,
  MAX_BATCH,
  isTrackedPath,
  outboundTarget,
  type ContentType,
  type EventType,
  type TrackEvent,
} from "./events";

/*
 * The browser half of analytics. No dependencies, no cookies, nothing typed
 * by the visitor: form events carry the field NAME only, never its value.
 *
 * Events wait in a queue and go to our own /events route (which forwards
 * them to the backend) every 10 seconds, when the queue is full, and with
 * navigator.sendBeacon when the tab is hidden or closed.
 *
 * Markup it reads (all optional):
 *   data-track="cta|nav|filter|download|share|video|gallery"  a click to count
 *   data-track-label / data-track-location                    override the button text / page area
 *   data-track-filter / data-track-value                      which filter and what was picked
 *   data-track-video="<id>"                                   a video's id (cover button and <video>)
 *   data-track-impression data-track-type data-track-id       a card: counted when seen and clicked
 *   data-track-list / data-track-position                     which list the card is in, and where
 *   form[data-track-form="booking|contact"]                   the funnel of a form
 * Links to WhatsApp, phone, email and social networks are noticed on their own.
 */

const ENDPOINT = "/events";
const FLUSH_MS = 10_000;
const HEARTBEAT_MS = 15_000;
/** Time on a page only counts while the visitor did something in the last 30 seconds. */
const IDLE_MS = 30_000;
const SEEN_MS = 1_000;

const RULES = ["valueMissing", "typeMismatch", "patternMismatch", "tooLong", "tooShort", "rangeUnderflow", "rangeOverflow", "stepMismatch", "badInput", "customError"] as const;

type Content = { content_type?: ContentType; object_id?: number };
type FormState = { name: string; started: boolean; submitted: boolean; last: string; done: Set<string>; errors: Set<string> };

const text = (value: string | null | undefined, max: number) => (value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function idOf(el: Element, attr: string): number | undefined {
  const n = Number(el.getAttribute(attr));
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/** "home", "portfolio", "project" and so on: the default list name for cards on a page. */
function pageName(path: string): string {
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return "home";
  if (parts.length === 1) return parts[0];
  return { services: "service", portfolio: "project", journal: "post" }[parts[0]] ?? parts[0];
}

function hasValue(field: Element): boolean {
  if (field instanceof HTMLInputElement) {
    if (field.type === "checkbox") return field.checked;
    if (field.type === "radio") {
      return Boolean(field.form?.querySelector(`input[type=radio][name="${CSS.escape(field.name)}"]:checked`));
    }
    return field.value.trim() !== "";
  }
  if (field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) return field.value.trim() !== "";
  return false;
}

function fieldName(el: EventTarget | null): { form: HTMLFormElement; field: string } | null {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return null;
  const form = el.form;
  if (!form?.dataset.trackForm) return null;
  return { form, field: el.name };
}

export type Tracker = { navigate: (path: string) => void; stop: () => void };

/** True when the browser asks not to be tracked (Do Not Track or Global Privacy Control). */
export function browserOptedOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

export function startTracker(firstPath: string): Tracker {
  const queue: TrackEvent[] = [];
  let path = firstPath;
  let active = isTrackedPath(path);
  let depth = new Set<number>();
  let seen = new WeakSet<Element>();
  let forms = new Map<HTMLFormElement, FormState>();
  let videoMarks = new WeakMap<Element, Set<number>>();
  const timers = new Map<Element, number>();
  let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
  let lastActive = Date.now();

  function push(type: EventType, value?: Record<string, string | number>, content: Content = {}) {
    if (!active) return;
    queue.push({ type, path, occurred_at: new Date().toISOString(), ...(value ? { value } : {}), ...content });
    if (queue.length >= MAX_BATCH) flush();
  }

  function flush() {
    while (queue.length) {
      const body = JSON.stringify({ events: queue.splice(0, MAX_BATCH) });
      try {
        // A string goes as text/plain, which needs no preflight; /events reads the text.
        if (navigator.sendBeacon?.(ENDPOINT, body)) continue;
      } catch {
        // Fall through to fetch.
      }
      void fetch(ENDPOINT, { method: "POST", body, keepalive: true, credentials: "same-origin" }).catch(() => {});
    }
  }

  function engaged() {
    const now = Date.now();
    if (visibleSince && now - lastActive < IDLE_MS) {
      const seconds = Math.round((now - visibleSince) / 1000);
      if (seconds >= 1) push("engaged_time", { seconds: Math.min(300, seconds) });
    }
    visibleSince = document.visibilityState === "visible" ? now : 0;
  }

  /** The visitor leaves a page: time spent, forms left half done. */
  function endPage() {
    engaged();
    for (const state of forms.values()) {
      if (state.started && !state.submitted) push("form_abandon", { form: state.name, last_field: state.last });
    }
    forms = new Map();
    flush();
  }

  /* ---- Cards seen ---- */

  function cardInfo(card: Element) {
    const container = card.parentElement?.closest("[data-track-list]") ?? null;
    const list = text(card.getAttribute("data-track-list") ?? container?.getAttribute("data-track-list") ?? pageName(path), 40);
    let position = Number(card.getAttribute("data-track-position"));
    if (!Number.isInteger(position) || position < 0) {
      const type = card.getAttribute("data-track-type");
      const peers = Array.from((container ?? document).querySelectorAll(`[data-track-impression][data-track-type="${type}"]`));
      position = Math.max(0, peers.indexOf(card));
    }
    const content: Content = {
      content_type: (card.getAttribute("data-track-type") as ContentType) || undefined,
      object_id: idOf(card, "data-track-id"),
    };
    return { value: { list, position }, content };
  }

  const io =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const el = entry.target;
              if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
                if (seen.has(el) || timers.has(el)) continue;
                timers.set(
                  el,
                  window.setTimeout(() => {
                    timers.delete(el);
                    if (seen.has(el) || !el.isConnected) return;
                    seen.add(el);
                    const { value, content } = cardInfo(el);
                    push("impression", value, content);
                  }, SEEN_MS),
                );
              } else {
                window.clearTimeout(timers.get(el));
                timers.delete(el);
              }
            }
          },
          { threshold: [0.5] },
        )
      : null;

  /* ---- New markup: cards to watch, forms shown, errors from the server ---- */

  let scanTimer = 0;
  function scan() {
    scanTimer = 0;
    if (!active) return;
    // Only cards with an id: the backend can't count a card it can't name.
    for (const card of document.querySelectorAll("[data-track-impression][data-track-id]")) io?.observe(card);
    for (const form of document.querySelectorAll<HTMLFormElement>("form[data-track-form]")) {
      let state = forms.get(form);
      if (!state) {
        state = { name: form.dataset.trackForm ?? "", started: false, submitted: false, last: "", done: new Set(), errors: new Set() };
        forms.set(form, state);
        push("form_view", { form: state.name });
      }
      // Fields the server sent back as wrong after a submit.
      for (const field of form.querySelectorAll<HTMLElement>("[aria-invalid=true][name]")) {
        const name = field.getAttribute("name") ?? "";
        if (!FORM_FIELDS.has(name) || state.errors.has(name)) continue;
        state.errors.add(name);
        state.submitted = false;
        push("form_error", { form: state.name, field: name, rule: "server" });
      }
    }
    // A form that went away after a submit was sent.
    for (const [form, state] of forms) if (!form.isConnected && state.submitted) forms.delete(form);
  }
  const mo = new MutationObserver(() => {
    if (!scanTimer) scanTimer = window.setTimeout(scan, 200);
  });
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-invalid"] });

  /* ---- Clicks ---- */

  function where(el: Element): string {
    const set = el.closest("[data-track-location]")?.getAttribute("data-track-location");
    if (set) return text(set, 40);
    if (el.closest("header")) return "header";
    if (el.closest("footer")) return "footer";
    return pageName(path);
  }

  function labelOf(el: Element): string {
    return text(el.getAttribute("data-track-label") || el.getAttribute("aria-label") || el.textContent, 80);
  }

  function onClick(e: MouseEvent) {
    const target = e.target instanceof Element ? e.target : null;
    if (!target || !active) return;
    const marked = target.closest("[data-track]");
    const link = target.closest<HTMLAnchorElement>("a[href]");
    const kind = marked?.getAttribute("data-track");

    if (marked && kind) {
      switch (kind) {
        case "cta":
        case "nav": {
          const label = labelOf(marked);
          if (label) push(kind === "cta" ? "cta_click" : "nav_click", { label, location: where(marked) });
          break;
        }
        case "filter":
          push("filter_used", {
            filter: text(marked.getAttribute("data-track-filter"), 30),
            value: text(marked.getAttribute("data-track-value"), 60) || "all",
          });
          break;
        case "download":
          push("download", { name: text(marked.getAttribute("data-track-label") || link?.pathname.split("/").pop(), 120) });
          break;
        case "share":
          push("share_click", { network: text(marked.getAttribute("data-track-value"), 20) });
          break;
        case "video": {
          const id = idOf(marked, "data-track-video");
          push("video_play", undefined, id ? { content_type: "video", object_id: id } : {});
          break;
        }
        case "gallery":
          push("gallery_open");
          break;
      }
    } else if (link && link.closest("header, footer")) {
      const label = labelOf(link);
      if (label) push("nav_click", { label, location: where(link) });
    }

    const card = target.closest("[data-track-impression][data-track-id]");
    if (card) {
      const { value, content } = cardInfo(card);
      push("card_click", value, content);
    }

    if (link) {
      const outbound = outboundTarget(link.getAttribute("href") ?? "", location.host);
      if (outbound) push("outbound_click", { target: outbound });
      if (link.hasAttribute("download") && kind !== "download") {
        push("download", { name: text(link.getAttribute("download") || link.pathname.split("/").pop(), 120) });
      }
    }
    // Outbound links unload the page; send now rather than hope for pagehide.
    if (link && link.target !== "_blank" && outboundTarget(link.getAttribute("href") ?? "", location.host)) flush();
  }

  /* ---- Scrolling and activity ---- */

  let scrollFrame = 0;
  function onScroll() {
    lastActive = Date.now();
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const doc = document.documentElement;
      const reached = ((window.scrollY + window.innerHeight) / Math.max(1, doc.scrollHeight)) * 100;
      for (const mark of [25, 50, 75, 100]) {
        if (!depth.has(mark) && reached >= (mark === 100 ? 98 : mark)) {
          depth.add(mark);
          push("scroll_depth", { percent: mark });
        }
      }
    });
  }
  const onActive = () => {
    lastActive = Date.now();
  };

  /* ---- Video files (YouTube and Vimeo players can't be watched from here) ---- */

  function onTime(e: Event) {
    const video = e.target;
    if (!(video instanceof HTMLVideoElement) || !video.duration) return;
    const id = idOf(video, "data-track-video");
    const content: Content = id ? { content_type: "video", object_id: id } : {};
    const marks = videoMarks.get(video) ?? new Set<number>();
    videoMarks.set(video, marks);
    if (e.type === "ended") {
      if (!marks.has(100)) push("video_complete", undefined, content);
      marks.add(100);
      return;
    }
    const pct = (video.currentTime / video.duration) * 100;
    for (const mark of [25, 50, 75]) {
      if (pct >= mark && !marks.has(mark)) {
        marks.add(mark);
        push("video_progress", { percent: mark }, content);
      }
    }
  }

  /* ---- Forms: names only, never values ---- */

  function onFocusIn(e: FocusEvent) {
    const hit = fieldName(e.target);
    const state = hit && forms.get(hit.form);
    if (!hit || !state || state.started) return;
    state.started = true;
    push("form_start", { form: state.name });
  }

  function onFieldDone(e: Event) {
    const hit = fieldName(e.target);
    const state = hit && forms.get(hit.form);
    if (!hit || !state || !FORM_FIELDS.has(hit.field) || !hasValue(e.target as Element)) return;
    state.last = hit.field;
    if (state.done.has(hit.field)) return;
    state.done.add(hit.field);
    push("field_completed", { form: state.name, field: hit.field });
  }

  function onInvalid(e: Event) {
    const hit = fieldName(e.target);
    const state = hit && forms.get(hit.form);
    if (!hit || !state || !FORM_FIELDS.has(hit.field)) return;
    const validity = (e.target as HTMLInputElement).validity;
    const rule = RULES.find((k) => validity[k]) ?? "invalid";
    push("form_error", { form: state.name, field: hit.field, rule });
  }

  function onSubmit(e: SubmitEvent) {
    const form = e.target instanceof HTMLFormElement ? e.target : null;
    const state = form && forms.get(form);
    if (!state) return;
    state.submitted = true;
    state.errors = new Set();
    push("form_submit", { form: state.name });
    flush();
  }

  /* ---- Leaving, hiding, the clock ---- */

  function onVisibility() {
    if (document.visibilityState === "hidden") {
      engaged();
      flush();
    } else {
      visibleSince = Date.now();
      lastActive = Date.now();
    }
  }
  const onPageHide = () => endPage();

  const listeners: Array<[EventTarget, string, EventListener, AddEventListenerOptions]> = [
    [document, "click", onClick as EventListener, { capture: true }],
    [window, "scroll", onScroll, { passive: true }],
    [document, "pointerdown", onActive, { passive: true, capture: true }],
    [document, "keydown", onActive, { passive: true, capture: true }],
    [document, "timeupdate", onTime, { capture: true }],
    [document, "ended", onTime, { capture: true }],
    [document, "focusin", onFocusIn as EventListener, { capture: true }],
    [document, "change", onFieldDone, { capture: true }],
    [document, "focusout", onFieldDone, { capture: true }],
    [document, "invalid", onInvalid, { capture: true }],
    [document, "submit", onSubmit as EventListener, { capture: true }],
    [document, "visibilitychange", onVisibility, {}],
    [window, "pagehide", onPageHide, {}],
  ];
  for (const [target, type, fn, options] of listeners) target.addEventListener(type, fn, options);
  const flushTimer = window.setInterval(flush, FLUSH_MS);
  const beat = window.setInterval(() => {
    if (document.visibilityState === "visible") engaged();
  }, HEARTBEAT_MS);
  scan();

  return {
    /** A client-side move to another page. The first page's view was recorded by the server. */
    navigate(next: string) {
      if (next === path) return;
      endPage();
      path = next;
      active = isTrackedPath(path);
      depth = new Set();
      seen = new WeakSet();
      videoMarks = new WeakMap();
      for (const t of timers.values()) window.clearTimeout(t);
      timers.clear();
      io?.disconnect();
      lastActive = Date.now();
      visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
      push("page_view");
      scan();
    },
    stop() {
      endPage();
      for (const [target, type, fn, options] of listeners) target.removeEventListener(type, fn, options);
      window.clearInterval(flushTimer);
      window.clearInterval(beat);
      window.clearTimeout(scanTimer);
      for (const t of timers.values()) window.clearTimeout(t);
      io?.disconnect();
      mo.disconnect();
    },
  };
}

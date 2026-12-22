import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { AppId } from "./windows";

type Detached = { popup: Window; restore: () => void };

// Move the live controls, keeping the same Preact tree, selection and pending turns.
export function usePopouts(activate: (app: AppId) => void) {
  const detached = useRef(new Map<AppId, Detached>());
  const [outside, setOutside] = useState<AppId[]>([]);
  const [blocked, setBlocked] = useState(false);
  const select = useRef(activate);
  select.current = activate;

  useLayoutEffect(() => {
    const closeAll = () => {
      for (const view of detached.current.values()) view.restore();
    };
    const displayChanged = () => {
      if (!("isExtended" in screen) || !screen.isExtended) closeAll();
    };
    window.addEventListener("pagehide", closeAll);
    if (screen instanceof EventTarget)
      screen.addEventListener("change", displayChanged);
    return () => {
      window.removeEventListener("pagehide", closeAll);
      if (screen instanceof EventTarget)
        screen.removeEventListener("change", displayChanged);
      closeAll();
    };
  }, []);

  function move(app: AppId, panel: HTMLElement | null) {
    if (!panel || detached.current.has(app)) return;
    const body = panel.querySelector<HTMLElement>(".window-body");
    if (!body) return;
    const popup = window.open("", "_blank", "popup,width=660,height=620");
    if (!popup) {
      setBlocked(true);
      return;
    }
    const doc = popup.document;
    doc.title = `${app} · It’s Fine`;
    doc.documentElement.lang = "en";
    for (const style of document.querySelectorAll(
      'style,link[rel="stylesheet"]',
    ))
      doc.head.append(style.cloneNode(true));
    doc.body.className = "desktop detached-app";
    const frame = doc.createElement("section");
    frame.className = panel.className;
    frame.setAttribute("aria-label", app);
    const marker = document.createComment(app);
    body.before(marker);
    frame.append(body);
    doc.body.append(frame);
    const focus = () => select.current(app);
    const restore = () => {
      if (!detached.current.delete(app)) return;
      popup.removeEventListener("pagehide", restore);
      popup.removeEventListener("focus", focus);
      marker.replaceWith(body);
      setOutside([...detached.current.keys()]);
      if (!popup.closed) popup.close();
    };
    detached.current.set(app, { popup, restore });
    setOutside([...detached.current.keys()]);
    popup.addEventListener("pagehide", restore);
    popup.addEventListener("focus", focus);
    body.querySelector<HTMLElement>("textarea:enabled")?.focus();
  }
  return {
    outside,
    move,
    blocked,
    dismiss: () => setBlocked(false),
    restore: (id: AppId) => detached.current.get(id)?.restore(),
    focus: (id: AppId) => detached.current.get(id)?.popup.focus(),
  };
}

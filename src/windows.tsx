import { Copy, Minus, Square, X } from "lucide-preact";
import type {
  ComponentChildren,
  RefObject,
  TargetedKeyboardEvent,
  TargetedPointerEvent,
} from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { z } from "zod/mini";
import { usePopouts } from "./popout";
import "./windows.css";

const shortcuts = ["Messages", "Loop", "Files", "Notes"] as const;
const apps = [...shortcuts, "Files 2", "Photos"] as const;
const halves = ["Left", "Right"] as const;
const quarters = [
  "Top left",
  "Top right",
  "Bottom left",
  "Bottom right",
] as const;
const appId = z.enum(apps);
const mode = z.enum(["Normal", ...halves, ...quarters]);
const box = z.object({
  left: z.number(),
  top: z.number(),
  width: z.number(),
  height: z.number(),
});
const layoutSchema = z.object({
  visible: z.array(appId),
  minimized: z.array(appId),
  maximized: z.array(appId),
  boxes: z.partialRecord(appId, box),
  modes: z.partialRecord(appId, mode),
  split: z.number(),
});

export type AppId = z.infer<typeof appId>;
export type Layout = z.infer<typeof layoutSchema>;
type Mode = z.infer<typeof mode>;
type Box = z.infer<typeof box>;
type Size = Pick<Box, "width" | "height">;
type Props = {
  children: Record<AppId, ComponentChildren>;
  icons: Record<AppId, string>;
  start:
    | ComponentChildren
    | ((open: (app: AppId) => void) => ComponentChildren);
  tray: ComponentChildren;
  previews?: Partial<Record<AppId, string>>;
  unread?: number;
  initial?: Layout;
  launchApp?: AppId;
  onChange?: (layout: Layout) => void;
  onActiveChange?: (app: AppId | null) => void;
  openApp?: RefObject<((app: AppId) => void) | null>;
  beforeClose?: (app: AppId, close: () => void) => void;
};

export function validLayout(value: unknown): value is Layout {
  const result = layoutSchema.safeParse(value);
  if (!result.success) return false;
  const open = [...result.data.visible, ...result.data.minimized];
  return new Set(open).size === open.length;
}

const minWidth = 350;
const minHeight = 310;
const narrow = 850;
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function initialLayout(initial?: Layout, launchApp?: AppId): Layout {
  const layout: Layout = initial ?? {
    visible: window.innerWidth <= narrow ? ["Messages"] : ["Loop", "Messages"],
    minimized: [],
    maximized: [],
    boxes: {},
    modes: {},
    split: 0.5,
  };
  if (!launchApp) return layout;
  return {
    ...layout,
    visible: [...layout.visible.filter((id) => id !== launchApp), launchApp],
    minimized: layout.minimized.filter((id) => id !== launchApp),
  };
}

function defaultBox(app: AppId, { width, height }: Size): Box {
  const pair = Math.min(1120, width - 128);
  const first = Math.min(Math.round((pair - 20) * 0.56), pair - 20 - minWidth);
  const start = Math.round((width - pair + 84) / 2);
  const right = start + first + 20;
  const heights = {
    Messages: 620,
    Loop: 530,
    Files: 580,
    Notes: 530,
    "Files 2": 580,
    Photos: 580,
  };
  const h = Math.min(heights[app], height - 48);
  const top = Math.round((height - h) / 2);
  switch (app) {
    case "Messages":
      return { left: start, top, width: first, height: h };
    case "Loop":
      return { left: right, top, width: pair - first - 20, height: h };
    case "Files 2":
      return { left: start + 20, top: top + 28, width: 570, height: h };
    case "Photos":
      return { left: start, top, width: first, height: h };
    case "Files":
      return {
        left: width - start - 470,
        top: top + 16,
        width: 570,
        height: h,
      };
    case "Notes":
      return { left: right - 54, top: top - 10, width: 440, height: h };
  }
}

// Fit a restored window without overwriting its saved position on a larger display.
function fit(rect: Box, size: Size): Box {
  const width = clamp(rect.width, minWidth, size.width);
  const height = clamp(rect.height, minHeight, size.height);
  return {
    left: clamp(rect.left, 0, size.width - width),
    top: clamp(rect.top, 0, size.height - height),
    width,
    height,
  };
}

function snap(mode: Mode | "Maximized", size: Size, split: number): Box {
  if (mode === "Maximized") return { left: 0, top: 0, ...size };
  const divider = clamp(
    Math.round(size.width * split),
    minWidth,
    size.width - minWidth,
  );
  const left = mode.toLowerCase().endsWith("left");
  const half = Math.floor(size.height / 2);
  const quarter = mode.includes(" ") && half >= minHeight;
  const top = quarter && mode.startsWith("Bottom") ? half : 0;
  return {
    left: left ? 0 : divider,
    top,
    width: left ? divider : size.width - divider,
    height: quarter && !top ? half : size.height - top,
  };
}

function adjust(
  rect: Box,
  size: Size,
  edge: string,
  dx: number,
  dy: number,
): Box {
  if (!edge)
    return fit({ ...rect, left: rect.left + dx, top: rect.top + dy }, size);
  const { left, top, width, height } = rect;
  const x = edge.includes("w")
    ? clamp(left + dx, 0, left + width - minWidth)
    : left;
  const y = edge.includes("n")
    ? clamp(top + dy, 0, top + height - minHeight)
    : top;
  const right = edge.includes("e")
    ? clamp(left + width + dx, left + minWidth, size.width)
    : left + width;
  const bottom = edge.includes("s")
    ? clamp(top + height + dy, top + minHeight, size.height)
    : top + height;
  return { left: x, top: y, width: right - x, height: bottom - y };
}

export function WindowManager({
  children,
  icons,
  start,
  tray,
  previews,
  initial,
  launchApp,
  unread,
  onChange,
  onActiveChange,
  beforeClose,
  openApp,
}: Props) {
  const [layout, setLayout] = useState(() => initialLayout(initial, launchApp));
  const [size, setSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight - 46,
  });
  const workspace = useRef<HTMLDivElement>(null);
  const focusApp = useRef(true);
  const [moving, setMoving] = useState(false);
  const active = layout.visible.at(-1) ?? null;
  const compact = size.width <= narrow;
  const popouts = usePopouts((app) => switchApp(app, "open", false));

  useLayoutEffect(() => {
    const area = workspace.current;
    if (!area) return;
    const resize = () =>
      setSize({ width: area.clientWidth, height: area.clientHeight });
    const observer = new ResizeObserver(resize);
    observer.observe(area);
    resize();
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (!moving) onChange?.(layout);
    if (!focusApp.current) return;
    focusApp.current = false;
    const panel =
      workspace.current?.querySelector<HTMLElement>(".window.active");
    const editor = panel?.querySelector<HTMLElement>(
      "[data-window-focus], textarea:enabled",
    );
    (editor ?? panel ?? workspace.current?.querySelector("button"))?.focus({
      preventScroll: true,
    });
  }, [layout, moving]);
  useLayoutEffect(() => onActiveChange?.(active), [active]);
  useLayoutEffect(() => {
    if (openApp) openApp.current = (app) => switchApp(app);
  });

  function switchApp(
    app: AppId,
    action: "open" | "minimize" | "close" = "open",
    focus = true,
  ) {
    if (!focus && active === app) return;
    if (action === "close") popouts.restore(app);
    else if (action === "open" && focus && popouts.outside.includes(app))
      popouts.focus(app);
    focusApp.current = focus;
    setLayout((old) => {
      const visible = old.visible.filter((id) => id !== app);
      const minimized = old.minimized.filter((id) => id !== app);
      if (action === "open") visible.push(app);
      if (action === "minimize") minimized.push(app);
      return { ...old, visible, minimized };
    });
  }

  function place(app: AppId, mode: Mode, rect?: Box) {
    setLayout((old) => ({
      ...old,
      maximized: old.maximized.filter((id) => id !== app),
      modes: { ...old.modes, [app]: mode },
      boxes: rect ? { ...old.boxes, [app]: rect } : old.boxes,
    }));
  }

  function renderWindow(app: AppId) {
    const index = layout.visible.indexOf(app);
    const maximized = compact || layout.maximized.includes(app);
    const mode = maximized ? "Maximized" : (layout.modes[app] ?? "Normal");
    const normal = fit(layout.boxes[app] ?? defaultBox(app, size), size);
    const rect = mode === "Normal" ? normal : snap(mode, size, layout.split);
    const toggle = () =>
      setLayout((old) => ({
        ...old,
        maximized: maximized
          ? old.maximized.filter((id) => id !== app)
          : [...old.maximized, app],
      }));
    const titleAction = maximized ? "Restore" : "Maximize";
    const menuId = `menu-${app.replaceAll(" ", "-")}`;
    const detached = popouts.outside.includes(app);
    const close = () => switchApp(app, "close");
    const askClose = () => (beforeClose ? beforeClose(app, close) : close());

    function drag(event: TargetedPointerEvent<HTMLElement>, edge = "") {
      if (
        compact ||
        event.button !== 0 ||
        !event.isPrimary ||
        (event.target as Element).closest("button")
      )
        return;
      const target = event.currentTarget;
      const divider =
        mode !== "Normal" &&
        ((edge === "e" && rect.left === 0) || (edge === "w" && rect.left > 0));
      target.setPointerCapture(event.pointerId);
      target.onpointermove = (e) => {
        const dx = e.clientX - event.clientX;
        const dy = e.clientY - event.clientY;
        if (Math.abs(dx) + Math.abs(dy) < 3) return;
        setMoving(true);
        if (divider) {
          const split =
            clamp(
              size.width * layout.split + dx,
              minWidth,
              size.width - minWidth,
            ) / size.width;
          setLayout((old) => ({ ...old, split }));
        } else if (!edge && mode !== "Normal") {
          place(
            app,
            "Normal",
            fit(
              {
                ...normal,
                left: e.clientX - normal.width / 2,
                top: e.clientY - 16,
              },
              size,
            ),
          );
        } else place(app, "Normal", adjust(rect, size, edge, dx, dy));
      };
      target.onlostpointercapture = () => {
        target.onpointermove = null;
        target.onlostpointercapture = null;
        setMoving(false);
      };
    }

    function keyboard(event: TargetedKeyboardEvent<HTMLButtonElement>) {
      if (compact || !event.key.startsWith("Arrow")) return;
      event.preventDefault();
      const dx =
        event.key === "ArrowRight" ? 16 : event.key === "ArrowLeft" ? -16 : 0;
      const dy =
        event.key === "ArrowDown" ? 16 : event.key === "ArrowUp" ? -16 : 0;
      place(
        app,
        "Normal",
        adjust(normal, size, event.shiftKey ? "se" : "", dx, dy),
      );
    }

    return (
      <section
        key={app}
        class={`window ${app.toLowerCase()}${active === app ? " active" : ""}`}
        hidden={index < 0 || (compact && active !== app)}
        style={{
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          zIndex: index + 1,
        }}
        aria-label={app}
        tabIndex={-1}
        onPointerDownCapture={() => switchApp(app, "open", false)}
        onFocusCapture={() => switchApp(app, "open", false)}
      >
        <fieldset
          class="bar"
          aria-label={`${app} window controls`}
          onPointerDown={(e) => drag(e)}
          onDblClick={(e) => {
            if (!compact && !(e.target as Element).closest("button")) toggle();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            document.getElementById(menuId)?.showPopover();
          }}
        >
          <button
            type="button"
            class="window-menu-button"
            aria-label={`${app} window menu`}
            popovertarget={menuId}
            onKeyDown={keyboard}
          >
            <img src={icons[app]} alt="" draggable={false} />
          </button>
          <span class="window-title">{app}</span>
          <div class="window-controls">
            <button
              type="button"
              class="minimize"
              aria-label={`Minimize ${app}`}
              onClick={() => switchApp(app, "minimize")}
            >
              <Minus size={15} />
            </button>
            {!compact && (
              <button
                type="button"
                class="maximize"
                aria-label={`${titleAction} ${app}`}
                onClick={toggle}
              >
                {maximized ? <Copy size={13} /> : <Square size={13} />}
              </button>
            )}
            <button
              type="button"
              class="close"
              aria-label={`Close ${app}`}
              onClick={askClose}
            >
              <X size={15} />
            </button>
          </div>
        </fieldset>
        <div
          class="window-menu"
          id={menuId}
          popover="auto"
          style={{
            top: `${rect.top + (compact ? 44 : 39)}px`,
            left: `${rect.left + 4}px`,
          }}
        >
          {!compact && (
            <>
              <button
                type="button"
                class="menu-maximize"
                popovertarget={menuId}
                onClick={toggle}
              >
                {titleAction}
              </button>
              {!detached && (
                <button
                  type="button"
                  class="menu-detach"
                  onClick={(e) => {
                    // Moving the app removes this button before native dismissal.
                    document.getElementById(menuId)?.hidePopover();
                    popouts.move(app, e.currentTarget.closest("section"));
                  }}
                >
                  Move to new window
                </button>
              )}
              {[
                ...halves,
                ...(size.height >= 2 * minHeight ? quarters : []),
              ].map((side) => (
                <button
                  type="button"
                  key={side}
                  popovertarget={menuId}
                  onClick={() => place(app, side)}
                >
                  Snap {side.toLowerCase()}
                </button>
              ))}
              <small>
                On the title icon, use arrows to move or Shift + arrows to
                resize.
              </small>
            </>
          )}
          <button
            type="button"
            popovertarget={menuId}
            onClick={() => switchApp(app, "minimize")}
          >
            Minimize
          </button>
          <button type="button" popovertarget={menuId} onClick={askClose}>
            Close
          </button>
        </div>
        <div class="window-body">{children[app]}</div>
        {detached && (
          <div class="outside">
            <p>{app} is open in another window.</p>
            <button type="button" onClick={() => popouts.focus(app)}>
              Go to window
            </button>
            <button type="button" onClick={() => popouts.restore(app)}>
              Bring back {app}
            </button>
          </div>
        )}
        {!maximized &&
          ["n", "e", "s", "w", "nw", "ne", "sw", "se"].map((edge) => (
            <div
              key={edge}
              class={`resize ${edge}`}
              onPointerDown={(e) => drag(e, edge)}
            />
          ))}
      </section>
    );
  }
  return (
    <div class="window-manager">
      <div class="workspace" ref={workspace}>
        <nav
          class="dock"
          aria-label="Desktop apps"
          hidden={!!active && (compact || layout.maximized.includes(active))}
        >
          {shortcuts.map((app) => (
            <button
              type="button"
              key={app}
              aria-label={`Open ${app}`}
              onClick={() => switchApp(app)}
            >
              <img src={icons[app]} alt="" />
              <span>{app}</span>
            </button>
          ))}
        </nav>
        {apps.map(renderWindow)}
        {popouts.blocked && (
          <div class="notice" role="alert">
            This browser blocked the new window.{" "}
            <button type="button" onClick={popouts.dismiss}>
              OK
            </button>
          </div>
        )}
      </div>
      <nav class="taskbar" aria-label="Taskbar">
        {typeof start === "function" ? start((app) => switchApp(app)) : start}
        <div class="tasks">
          {apps
            .filter(
              (id, i) =>
                i < shortcuts.length ||
                layout.visible.includes(id) ||
                layout.minimized.includes(id),
            )
            .map((app) => (
              <button
                type="button"
                key={app}
                class="task"
                aria-label={app}
                data-preview={previews?.[app] ?? app}
                aria-pressed={active === app}
                data-open={
                  layout.visible.includes(app) || layout.minimized.includes(app)
                    ? "true"
                    : "false"
                }
                onClick={() =>
                  switchApp(
                    app,
                    active === app && !popouts.outside.includes(app)
                      ? "minimize"
                      : "open",
                  )
                }
              >
                <img src={icons[app]} alt="" />
                <span>{app}</span>
                {app === "Messages" && !!unread && (
                  <i class="unread">{unread}</i>
                )}
              </button>
            ))}
        </div>
        {tray}
        <button
          type="button"
          class="show-desktop"
          aria-label="Show desktop"
          title="Show desktop"
          onClick={() =>
            setLayout({
              ...layout,
              visible: [],
              minimized: [...layout.minimized, ...layout.visible],
            })
          }
        />
      </nav>
    </div>
  );
}

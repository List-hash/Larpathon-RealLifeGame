import {
  ChevronLeft,
  ChevronRight,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-preact";
import { useRef } from "preact/hooks";
import { type PhotoId, photos, type View } from "./library";
import { Picture } from "./picture";
import type { Story } from "./stories";

type Props = {
  story: Story;
  id: PhotoId;
  view: View;
  update: (change: Partial<View>) => void;
  step: (direction: number) => void;
};

export function PhotoViewer({ story, id, view, update, step }: Props) {
  const frame = useRef<HTMLElement>(null);
  const pan = useRef({ x: 0, y: 0 });
  const { zoom, rotation, comparing } = view;
  const portrait = rotation % 180 !== 0;
  const gallery = photos(story);
  const details = gallery[id];

  function magnify(percent: number) {
    const el = frame.current;
    if (!el) return;
    const scale = percent / zoom;
    const x = (el.scrollLeft + el.clientWidth / 2) * scale;
    const y = (el.scrollTop + el.clientHeight / 2) * scale;
    update({ zoom: percent });
    requestAnimationFrame(() => {
      el.scrollTo(x - el.clientWidth / 2, y - el.clientHeight / 2);
    });
  }

  return (
    <>
      <div class="zoom-controls">
        <button
          type="button"
          aria-label="Previous photo"
          title="Previous photo"
          onClick={() => step(-1)}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          type="button"
          aria-label="Next photo"
          title="Next photo"
          onClick={() => step(1)}
        >
          <ChevronRight size={16} />
        </button>
        {!comparing && (
          <>
            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom out"
              disabled={zoom === 100}
              onClick={() => magnify(zoom - 50)}
            >
              <ZoomOut size={16} />
            </button>
            <output aria-label="Zoom">{zoom}%</output>
            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom in"
              disabled={zoom === 300}
              onClick={() => magnify(zoom + 50)}
            >
              <ZoomIn size={16} />
            </button>
            <button
              type="button"
              disabled={zoom === 100}
              onClick={() => magnify(100)}
            >
              Fit
            </button>
            <button
              type="button"
              title="Rotate clockwise"
              aria-label="Rotate clockwise"
              onClick={() =>
                update({ rotation: (rotation + 90) % 360, zoom: 100 })
              }
            >
              <RotateCw size={16} />
            </button>
          </>
        )}
        {(id === "post" || id === "original") && (
          <button
            type="button"
            aria-pressed={comparing}
            onClick={() => update({ comparing: !comparing })}
          >
            {comparing ? "Single photo" : "Compare"}
          </button>
        )}
      </div>
      {comparing ? (
        <div class="photo-comparison">
          {(["original", "post"] as const).map((photo) => (
            <figure key={photo}>
              <Picture story={story} id={photo} />
              <figcaption>
                <b>{photo === "original" ? "Original" : "Posted on Loop"}</b>
                <small>{gallery[photo].uploaded || gallery[photo].taken}</small>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <figure
          class={`inspection${portrait ? " vertical" : ""}`}
          ref={frame}
          tabIndex={zoom > 100 ? 0 : undefined}
          onPointerDown={(event) => {
            if (
              zoom === 100 ||
              event.pointerType !== "mouse" ||
              event.button !== 0
            )
              return;
            const el = event.currentTarget;
            el.setPointerCapture(event.pointerId);
            pan.current = {
              x: event.clientX + el.scrollLeft,
              y: event.clientY + el.scrollTop,
            };
          }}
          onPointerMove={(event) => {
            const el = event.currentTarget;
            if (
              event.pointerType === "mouse" &&
              el.hasPointerCapture(event.pointerId)
            )
              el.scrollTo(
                pan.current.x - event.clientX,
                pan.current.y - event.clientY,
              );
          }}
        >
          <div class="photo-canvas" style={{ width: `${zoom}%` }}>
            <div
              style={{
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
              }}
            >
              <Picture story={story} id={id} draggable={zoom === 100} />
            </div>
          </div>
        </figure>
      )}
      <div class="file-details">
        <p>{details.detail}</p>
        <small>Taken {details.taken}</small>
        {details.uploaded && <small>Uploaded {details.uploaded}</small>}
      </div>
    </>
  );
}

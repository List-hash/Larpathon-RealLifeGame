import { type PhotoId, photoDragType, photos } from "./library";
import type { Story } from "./stories";

export function Picture({
  id,
  story,
  thumbnail = false,
  draggable = true,
}: {
  id: PhotoId;
  story: Story;
  thumbnail?: boolean;
  draggable?: boolean;
}) {
  const picture = photos(story)[id];
  return (
    <span
      class={`photo photo-${id} ${id === "post" ? `feed-${story.id}` : ""}`}
    >
      <img
        src={picture.src}
        alt={thumbnail ? "" : picture.alt}
        draggable={draggable}
        onDragStart={(event) => {
          if (!draggable || !event.dataTransfer) return;
          event.dataTransfer.clearData();
          event.dataTransfer.effectAllowed = "copy";
          event.dataTransfer.setData(photoDragType, id);
        }}
      />
    </span>
  );
}

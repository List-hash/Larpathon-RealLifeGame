import { z } from "zod/mini";
import type { Story } from "./stories";

// Only these asset IDs cross into Messages. Filenames, file contents and edits
// stay on the fictional disk, even when a player renames a picture.
export const photoDragType = "application/x-its-fine-photo";
export const photoIds = ["original", "post", "cat", "coast"] as const;
export type PhotoId = (typeof photoIds)[number];

export function photos(story: Story) {
  const src = `/art/${story.id}.svg`;
  const taken =
    story.id === "booth"
      ? `${story.date} · 7:10 pm`
      : story.id === "print"
        ? "Yesterday · 4:20 pm"
        : story.id === "echo"
          ? "Yesterday · 5:10 pm"
          : `${story.date} · 8:02 pm`;
  const uploaded = `${story.date} · ${story.post.time}`;
  return {
    original: {
      name: story.file.name,
      src,
      alt: story.file.alt,
      detail: story.file.detail,
      taken,
      uploaded: "",
    },
    post: {
      name: "loop-capture.png",
      src,
      alt: story.post.alt,
      detail: `${story.post.handle} · ${story.post.caption}`,
      taken,
      uploaded,
    },
    cat: {
      name: "roof-cat.png",
      src: new URL("./skyline.svg", import.meta.url).href,
      alt: "A cat with two yellow eyes sits on a rooftop beneath a crescent moon.",
      detail: "Pippin · Across the street from the bus stop.",
      taken: "12 Sep · 7:50 pm",
      uploaded: "12 Sep · 8:22 pm",
    },
    coast: {
      name: "last-ferry.png",
      src: new URL("./coast.svg", import.meta.url).href,
      alt: "A small white ferry and two gulls beside the pier in the evening sun.",
      detail: "Mira · Pier trip, late summer.",
      taken: "31 Aug · 6:12 pm",
      uploaded: "1 Sep · 9:24 am",
    },
  };
}

export const folders = [
  "Pictures",
  "Album",
  "Downloads",
  "Screenshots",
  "Shared albums",
  "Pier trip",
  "Documents",
] as const;
export const locations = [...folders, "Recent files", "Recycle Bin"] as const;
export type Folder = (typeof folders)[number];
export type Location = (typeof locations)[number];
export const parent: Partial<Record<Location, Folder>> = {
  Album: "Pictures",
  "Pier trip": "Shared albums",
};

export function folderName(story: Story, folder: Location) {
  return folder === "Album" ? story.name : folder;
}

const fileSchema = z.object({
  id: z.string(),
  name: z.string(),
  folder: z.enum(folders),
  deleted: z.optional(z.boolean()),
  photo: z.optional(z.enum(photoIds)),
  text: z.optional(z.string()),
});
export type FileItem = z.infer<typeof fileSchema>;

export function initialFiles(story: Story): FileItem[] {
  const gallery = photos(story);
  const source: Record<PhotoId, Folder> = {
    original: "Album",
    post: "Screenshots",
    cat: "Pictures",
    coast: "Pier trip",
  };
  return [
    ...photoIds.map((photo) => ({
      id: photo,
      name: gallery[photo].name,
      folder: source[photo],
      photo,
    })),
    {
      id: "memo",
      name: story.file.sidecar,
      folder: "Album",
      text: story.file.memo,
    },
    {
      id: "schedule",
      name: "ferry-times.txt",
      folder: "Downloads",
      text: "Summer timetable · Pier 4\nAfternoon departures every half hour. Last ferry at 6:15 pm. Bicycles welcome.",
    },
  ];
}

const locationSchema = z.object({
  folder: z.enum(locations),
  query: z.string(),
  item: z.optional(z.string()),
});
const viewSchema = z.object({
  ...locationSchema.shape,
  past: z.array(locationSchema),
  future: z.array(locationSchema),
  list: z.boolean(),
  sort: z.enum(["Name", "Type", "Recently opened"]),
  zoom: z.union([100, 150, 200, 250, 300].map((value) => z.literal(value))),
  rotation: z.union([0, 90, 180, 270].map((value) => z.literal(value))),
  comparing: z.boolean(),
});
export type View = z.infer<typeof viewSchema>;
export type Address = z.infer<typeof locationSchema>;
export const initialView: View = {
  folder: "Album",
  query: "",
  past: [],
  future: [],
  list: false,
  sort: "Name",
  zoom: 100,
  rotation: 0,
  comparing: false,
};

// v1 saves only had a single file and zoom. Leave the new fields optional so
// opening an old checkpoint can restore its exact picture and unsaved text.
const appSchema = z.object({
  notes: z.string(),
  wrap: z.boolean(),
  comments: z.boolean(),
  file: z.nullable(z.enum(["photo", "text"])),
  zoom: viewSchema.shape.zoom,
  disk: z.optional(z.array(fileSchema)),
  recent: z.optional(z.array(z.string())),
  noteId: z.optional(z.string()),
  loopFilter: z.optional(z.string()),
  savedPosts: z.optional(z.array(z.string())),
  views: z.optional(
    z.partialRecord(z.enum(["Files", "Files 2", "Photos"]), viewSchema),
  ),
});
export type AppState = z.infer<typeof appSchema>;
export const initialAppState: AppState = {
  notes: "",
  wrap: true,
  comments: false,
  file: null,
  zoom: 100,
};

export function isAppState(value: unknown): value is AppState {
  const result = appSchema.safeParse(value);
  if (!result.success) return false;
  const { disk, noteId } = result.data;
  if (noteId && !disk?.some((f) => f.id === noteId && f.text !== undefined))
    return false;
  if (!disk) return true;
  const ids = new Set(disk.map((file) => file.id));
  return (
    ids.size === disk.length &&
    disk.every(
      (file) =>
        !!file.id &&
        !!file.name &&
        (file.photo === undefined) !== (file.text === undefined),
    ) &&
    [...photoIds, "memo"].every((id) => ids.has(id))
  );
}

export function fileView(
  state: AppState,
  panel: "Files" | "Files 2" | "Photos",
): View {
  const saved = state.views?.[panel];
  if (saved) return saved;
  if (panel === "Files" && state.file) {
    return {
      ...initialView,
      item: state.file === "photo" ? "original" : "memo",
      zoom: state.zoom,
    };
  }
  return initialView;
}

export function remember(state: AppState, id: string) {
  return [id, ...(state.recent ?? []).filter((key) => key !== id)];
}

export function takenName(
  files: FileItem[],
  name: string,
  folder: Folder,
  exclude?: string,
) {
  return files.some(
    (file) =>
      !file.deleted &&
      file.id !== exclude &&
      file.folder === folder &&
      file.name.toLowerCase() === name.toLowerCase(),
  );
}

// Copy and restore never overwrite a more recent file with the same name.
export function uniqueName(files: FileItem[], name: string, folder: Folder) {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = name.slice(stem.length);
  let candidate = name;
  for (let n = 2; takenName(files, candidate, folder); n++)
    candidate = `${stem} (${n})${ext}`;
  return candidate;
}

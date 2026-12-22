import { updates } from "./friends.ts";
import type { PhotoId } from "./library.ts";
import type { Story } from "./stories.ts";
export type Post = {
  photo?: Exclude<PhotoId, "original">;
  time?: string;
  handle: string;
  owner: string;
  caption: string;
  tag: string;
  comment: string;
  author: string;
  edited?: string;
};

export function timeline(story: Story): Post[] {
  const { June, Sol } = updates(story);
  const tag =
    {
      booth: "#pierclub",
      print: "#tidepool",
      echo: "#demo",
      encore: "#openmic",
    }[story.id] ?? "#tonight";
  return [
    {
      ...story.post,
      photo: "post",
      tag,
      author: "@pippin",
    },
    {
      handle: "@june",
      owner: "June",
      time: `${story.date} · 9:18 pm`,
      caption: June.post,
      author:
        story.id === "encore" || story.id === "booth"
          ? "@mira"
          : story.id === "echo"
            ? "@pippin"
            : "@sol",
      comment: June.comment,
      tag,
    },
    {
      handle: "@sol",
      owner: "Sol",
      time: `${story.date} · 8:54 pm`,
      caption: Sol.post,
      author:
        story.id === "echo"
          ? "@mira"
          : story.id === "booth"
            ? "@pippin"
            : "@june",
      comment: Sol.comment,
      tag,
    },
    {
      handle: "@june",
      owner: "June",
      time: "8 Oct · 11:45 pm",
      caption:
        "Side B is taking requests. Tonight’s theme is songs you only know because your older sister played them through the wall.",
      author: "@sol",
      comment: "Can you play the one that goes da da DA da? She’ll know.",
      tag: "#sideB",
    },
    {
      handle: "@sol",
      owner: "Sol",
      time: "30 Sep · 4:02 pm",
      caption:
        "Left a disposable camera on the counter at The Lantern for a week. Just got the film back. Twenty-six photos of the same cinnamon bun.",
      author: "@pippin",
      comment: "You’re welcome. Frame 19 is the one.",
      tag: "#darkroom",
    },
    {
      photo: "cat",
      handle: "@pippin",
      owner: "Pippin",
      caption: "Roof cat is back! Same spot. Same bus. Still won’t wave.",
      edited: "Thought he’d moved away.",
      author: "@mira",
      comment: "he only waves at the first bus",
      tag: "#afterhours",
    },
    {
      handle: "@mira",
      owner: "Mira",
      time: "5 Sep · 10:16 pm",
      caption:
        "made a tape for the bus home. the last song ends right as the doors open. nobody tell the driver to go faster",
      author: "@june",
      comment: "Send me the running order for Sunday’s show?",
      tag: "#sideB",
    },
    {
      photo: "coast",
      handle: "@mira",
      owner: "Mira",
      caption:
        "Last ferry, last day of summer. We made it with three minutes to spare.",
      author: "@pippin",
      comment: "I can still hear those gulls.",
      tag: "#afterhours",
    },
  ];
}

import type { Story } from "./stories.ts";

export const contacts = ["Mira", "Pippin", "June", "Sol"] as const;
export type Contact = (typeof contacts)[number];
export type Friend = Exclude<Contact, "Mira">;
export const handles = {
  Mira: "mira",
  Pippin: "pippin",
  June: "june",
  Sol: "sol",
} as const;
export const bios = {
  Mira: "Singer, illustrator, keeper of old photos. Writes in short lowercase messages.",
  Pippin:
    "Enthusiastic, loyal and a little impulsive. Loves gossip, snacks and the roof cat.",
  June: "Runs sound at The Lantern and hosts a late radio slot. Direct, precise, dry humour.",
  Sol: "Film photographer and part-time print shop assistant. Warm, observant, easily distracted by good light.",
};

type Lead = Story["pippin"] & { post: string; comment: string };
type Night = Record<"June" | "Sol", Lead>;
const nights: Record<string, Night> = {
  encore: {
    June: {
      history: [
        "Sound check at six. Someone tell Pippin please.",
        "What went wrong last time?",
        "Two cups of coffee on the mixing desk. Both full.",
      ],
      opener: "I’m still winding cables. How much of the set did you catch?",
      witnessed:
        "Mira asked me to leave one house light on by the front row. Usually she likes it pitch black.",
      detail:
        "It was the lamp by the door. She wanted to see someone from the stage. Didn’t say who.",
      post: "One mic, one lamp and an entire room holding its breath for the last verse. Good night at the desk.",
      comment: "you can actually hear the front door bell in the quiet bit",
    },
    Sol: {
      history: [
        "Got a spare roll of film. Any requests?",
        "Get a shot of the whole room.",
        "From the back, then. Nobody sees me coming.",
      ],
      opener: "My last frame came out a little odd.",
      witnessed:
        "I took the group shot after the show. Mira stepped out of it to look through the front window.",
      detail:
        "She came back for the scarf after everyone left. Wouldn’t let me put it in lost property.",
      post: "If you’re in tonight’s group shot, come find me tomorrow. I’ve got doubles. Missing one face, though.",
      comment: "I was behind a speaker. That counts.",
    },
  },
  echo: {
    June: {
      history: [
        "Putting together Friday’s local hour. Any leads?",
        "Ask Mira what’s ready.",
        "I’ll wait for a finished mix.",
      ],
      opener: "Did that song actually get cleared for air?",
      witnessed:
        "Three people requested Mira’s demo for the radio tonight. I hadn’t even heard it until your post.",
      detail:
        "I haven’t played it on air. I only use songs the artist sends me directly.",
      post: "For everyone requesting that new track, I need a yes from the artist before it goes on air.",
      comment: "Good call. I thought it was out already!",
    },
    Sol: {
      history: [
        "Want the scans of those cassette covers?",
        "Send them to Mira first.",
        "Already did. She picked the pink one.",
      ],
      opener: "Is that the rough cover I saw on Loop?",
      witnessed:
        "Mira asked for a tiny lock on the cover. I drew it right by the stickers.",
      detail:
        "There were two versions. The one without a lock was for a future release. I never saw that version posted.",
      post: "A tiny padlock is surprisingly hard to draw at sticker size. Squint and it looks like a handbag.",
      comment: "i could tell what it was straight away",
    },
  },
  print: {
    June: {
      history: [
        "What size are the festival posters?",
        "Just big enough for the café window.",
        "Excellent. Hides the crack.",
      ],
      opener: "Still working on the festival announcements here.",
      witnessed:
        "People keep asking me for the name of the person who drew the waves. They’re all guessing you.",
      detail:
        "I read the caption out loud on air. If I’ve got the artist wrong I can fix that in tomorrow’s show.",
      post: "Last call for festival credits before tomorrow’s broadcast. Spell your name twice for me.",
      comment: "I can bring the original artwork over.",
    },
    Sol: {
      history: [
        "Did you leave a margin for the cutter?",
        "Both our names are at the bottom.",
        "Make sure they’re inside the dotted line.",
      ],
      opener: "I just clocked in at the print shop. Have you seen the stack?",
      witnessed:
        "I swept a heap of paper strips off the floor. Little blue letters on every single one.",
      detail:
        "I pieced one together. It said ‘Illustration by Mira’. The order said to trim right to the edge.",
      post: "Kept a box of blue paper offcuts from today’s run. There’s writing on them, so I’m hanging onto them for now.",
      comment: "Can I see one before my show?",
    },
  },
  booth: {
    June: {
      history: [
        "I’ve got enough tokens for one photo strip.",
        "Keep them for the pier tonight.",
        "I’ll be there with my best terrible smile.",
      ],
      opener: "That booth has a brutal countdown.",
      witnessed:
        "Mira asked us to step outside for one frame. I thought she needed room to fix her crown.",
      detail:
        "We piled back in when the flash went off. I heard her ask for another try, but we’d used the last token.",
      post: "Four flashes, three good photos, one suspicious streak of gold. That’s a wrap on pier season.",
      comment: "the gold one was my favourite actually",
    },
    Sol: {
      history: [
        "The booth closes for winter tomorrow.",
        "One last strip before it goes?",
        "Meet by the change machine.",
      ],
      opener: "I just scanned the whole strip. All four frames.",
      witnessed:
        "The smudged one is just the two of you. June and I are in the other three.",
      detail:
        "Mira asked for the uncut scan before you cleaned it up for Loop. I put a copy in your album too.",
      post: "Booth tip for next summer. Wait for the SECOND beep before you move. Trust me on this.",
      comment: "Perfect view from outside the booth. You all jumped at once.",
    },
  },
};

export function updates(story: Story) {
  const night = nights[story.id];
  if (!night) throw new Error("Missing friend updates");
  return night;
}
export function friend(story: Story, name: Friend): Story["pippin"] {
  return name === "Pippin" ? story.pippin : updates(story)[name];
}

import { z } from "zod";
import type { Variation } from "../src/energy.ts";
import { askFriend, type Reply, respond } from "../src/game.ts";
import { type Story, stories, type Topic, topics } from "../src/stories.ts";

export const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const id = identifier;
const night = z
  .string()
  .refine((name) => stories.some((story) => story.id === name));
const line = z.string().trim().min(1).max(960);
const prose = z.string().trim().min(1).max(240);
export const chatSchema = z.strictObject({
  id,
  night,
  contact: z.enum(["mira", "pippin", "june", "sol"]).optional(),
  previous: z.array(z.strictObject({ line, reply: prose })).max(5),
  mentioned: z.array(z.enum(topics)).max(topics.length),
  warned: z.boolean(),
  move: z.strictObject({ line, topic: z.enum(topics).optional() }),
  variation: z.strictObject({ opener: prose, hint: prose }).optional(),
});
export const actionSchema = z.union([
  chatSchema,
  z.strictObject({ action: z.literal("generate"), id, night }),
  z.strictObject({ action: z.literal("voice"), id, session: identifier }),
  z.strictObject({ action: z.enum(["accept", "cancel", "end"]), id }),
]);

export type Request = z.infer<typeof chatSchema>;
type Perspective = {
  motivations: Variation[];
  mira: Record<Topic, string>;
  pippin: string;
  repair: string;
};

// Each variation builds on the same visible incident, changing what Mira
// wanted and why it hurts. Only her private side of the story changes.
const perspectives: Record<string, Perspective> = {
  booth: {
    motivations: [
      {
        opener: "Everyone wants copies of the booth pictures!",
        hint: "i was going to send one to my gran",
        invitation: "can i tell you who made the crown?",
        confession:
          "gran made that crown for us the first summer. she can’t get to the pier now. sending her the picture of us wearing it is how i take her along.",
      },
      {
        opener: "I nearly threw the blurry one away. Lucky Sol scanned it.",
        hint: "i actually liked that you could see us laughing",
        invitation: "can i explain why i liked the bad take?",
        confession:
          "i never like how i look in pictures. that one caught me laughing so hard i forgot to pose. it was the only one i felt like myself in.",
      },
      {
        opener: "The group shot is getting so many likes!",
        hint: "i wanted to keep one thing off loop",
        invitation: "can i ask for a favour about the last frame?",
        confession:
          "i wanted us to each have a copy of the blurry one, just between us. when you said you cut it out i didn’t know if you’d saved it. could we keep that one private?",
      },
    ],
    mira: {
      promise: "there’s a whole row of them above my bed",
      event: "we ran out of tokens before we could try again",
      detail: "i can still make out the two of us under that crown",
    },
    pippin: "We all squeezed in. I didn’t know she wanted a turn without us.",
    repair: "could we get the last one from sol before winter?",
  },
  encore: {
    motivations: [
      {
        opener: "Sorry I missed your set. Is there a recording?",
        hint: "i was hoping you’d catch the last verse",
        invitation: "i kept the ending secret for a reason. can i tell you?",
        confession:
          "i wrote the last verse about our walk home after school. i wanted to watch you figure it out. hearing it on a recording won’t be the same.",
      },
      {
        opener: "I’m so sorry I didn’t make it. Were you okay getting home?",
        hint: "it’s what happened after i got off the stage",
        invitation: "can we talk about why i didn’t want to stay afterwards?",
        confession:
          "everyone had someone to run up to after their song. i just went back to the chair and picked up my scarf. i felt so alone.",
      },
      {
        opener: "I lost track of time. I wish I could’ve been there.",
        hint: "i spent half the set wondering if you were okay",
        invitation: "can i explain why i kept looking at the door?",
        confession:
          "you always text if you’re going to be late. i thought something awful had happened. i needed a message so i could stop worrying and just sing.",
      },
    ],
    mira: {
      promise:
        "you said seven. i thought even if you ran late you’d let me know",
      event:
        "i got all the way through my own song. i wish i could tell you what that felt like",
      detail:
        "i moved the scarf every time someone came through the door. kept thinking it was you",
    },
    pippin:
      "She kept checking the door from the stage. I can tell you where she was looking, but you’d have to ask why.",
    repair:
      "next time could you let me know as soon as you realise you can’t make it?",
  },
  echo: {
    motivations: [
      {
        opener: "Did you see how many people are sharing your demo?",
        hint: "it’s who might hear it next",
        invitation:
          "there’s someone i wanted to play it for myself. can i explain?",
        confession:
          "that was supposed to be a surprise for my sister. now i’m scared she’ll hear it in the group before i get to play it for her. can we take it down?",
      },
      {
        opener: "People are already asking about the full song!",
        hint: "did you see what i called that take?",
        invitation: "can i tell you why i’m so nervous about releasing it?",
        confession:
          "i wasn’t even sure i wanted to finish that song. now everyone expects a whole track from me. i need room to decide what i make next.",
      },
      {
        opener: "The group can’t stop talking about your laugh. Did you see?",
        hint: "it wasn’t only the laugh i wanted to keep private",
        invitation:
          "do you remember how we used to send each other unfinished songs?",
        confession:
          "those messy recordings were our thing. i didn’t have to be good, i could just be silly with you. i miss feeling safe enough to do that.",
      },
    ],
    mira: {
      promise: "i remember reading ‘just between us’ twice before i sent it",
      event: "every time my phone lights up it’s somebody else who’s heard it",
      detail:
        "i called that album ‘for your ears only’. i meant that literally",
    },
    pippin:
      "I forwarded what I saw on Loop. I didn’t see her original message to you, so I don’t know what she agreed to.",
    repair:
      "could you take it off loop first? please don’t make another post about it",
  },
  print: {
    motivations: [
      {
        opener:
          "The festival asked if I’m taking commissions after seeing the poster!",
        hint: "it’s the comment under your post",
        invitation:
          "can i tell you what i hoped would happen when people saw the waves?",
        confession:
          "i was hoping someone might ask me to do another illustration. now everyone who likes my work is asking you. could you tell them how to find me?",
      },
      {
        opener: "The posters are up. Did your mum like ours?",
        hint: "i thought we’d see our names together",
        invitation: "can i tell you why i wanted two names on there?",
        confession:
          "i’ve wanted us to make something together for years. seeing you call it your poster hurt more than the printer cutting our names off. i thought this was ours.",
      },
      {
        opener:
          "Got your poster? The print shop says we can order another run.",
        hint: "i’ve been thinking about how many copies are already out there",
        invitation:
          "before you order anything, can i explain what i’m worried about?",
        confession:
          "i was so excited to get my first credit. now i’m worried you’ll spend money we don’t have fixing every copy. one signed print for mum and a correction on loop would mean so much.",
      },
    ],
    mira: {
      promise: "mum was looking for the bit where our names were meant to be",
      event:
        "someone thought you drew the whole ocean. i stared at that comment for ages",
      detail:
        "both names were in the original. the whole strip is missing on the ones at the pier",
    },
    pippin:
      "I saw the printed version at the pier and the comment under your post. I wasn’t there when you placed the order.",
    repair:
      "could you correct that comment on loop first? people are still seeing it",
  },
};

function setting(night: string) {
  const story = stories.find(({ id }) => id === night);
  const perspective = perspectives[night];
  if (!story || !perspective) throw new Error("Unknown night");
  return { story, perspective };
}

export function variation(night: string, index: number) {
  const { motivations } = setting(night).perspective;
  const choice = motivations[index % motivations.length];
  if (!choice) throw new Error("Missing variation");
  return choice;
}

function witness(
  story: Story,
  perspective: Perspective,
  request: Request,
): Reply {
  const { detail, witnessed } = story.pippin;
  const line = request.move.line;
  const told = (reply: string) =>
    request.previous.some((turn) => turn.reply === reply);
  let reply: string;
  if (/\b(thanks?|ty|thank you)\b/i.test(line))
    reply = "Anytime. I’ll leave it to you two to talk it through.";
  else if (/\b(why|feel|felt|think|angry|mad|secret|upset)\b/i.test(line))
    reply = perspective.pippin;
  else if (
    request.move.topic === "detail" ||
    (told(witnessed) && !told(detail))
  )
    reply = detail;
  else if (
    !told(witnessed) &&
    (request.move.topic ||
      /[?]|\b(mira|tell|saw|look|post|loop|happened|more|there)\b/i.test(line))
  )
    reply = witnessed;
  else if (told(witnessed) && told(detail)) reply = perspective.pippin;
  else reply = "Hey! Do you mean what I saw tonight, or something else?";
  return { tone: "ask", reply };
}

export function answer(request: Request): Reply {
  const { story, perspective } = setting(request.night);
  if (request.contact === "pippin") return witness(story, perspective, request);
  if (request.contact === "june" || request.contact === "sol") {
    const name = request.contact === "june" ? "June" : "Sol";
    return askFriend(story, request.previous, request.move.line, name);
  }
  const { topic, line } = request.move;
  const previous = request.previous.at(-1);
  const text = line.toLowerCase().replace(/[’']/g, "");
  const hint = request.variation?.hint ?? story.hint;
  const memory = topic ?? request.mentioned.at(-1);
  let { tone } = respond(story, [], line);
  if (tone === "pressure")
    return {
      tone,
      reply: "please stop pushing. i need you to listen or i’m going to go.",
    };
  if (
    /\b(no rush|take (your|ur) time|im all ears|want company|tell me when|here if|hear you out|that sounds|mustve felt|howd (that|it) feel|is it okay if|wanna vent)\b/.test(
      text,
    ) ||
    (previous &&
      /\b(yes|yeah|yep|please do|go ahead|of course|sure|absolutely)\b/.test(
        text,
      ))
  )
    tone = "listen";
  else if (
    /\b(make (it|this) right|make it up to|let (you|u) down|on me|my mistake|i owe you)\b/.test(
      text,
    )
  )
    tone = "repair";
  else if (
    tone === "unclear" &&
    (topic ||
      /\b(wdym|whats up|anything happen|what about|was it|what else|why|can you explain)\b/.test(
        text,
      ))
  )
    tone = "ask";

  if (request.warned && (tone === "listen" || tone === "repair"))
    return {
      tone,
      reply: "okay. thanks for slowing down. can i try saying it my way?",
    };
  if (tone === "repair") return { tone, reply: perspective.repair };
  if (tone === "listen")
    return {
      tone,
      reply: previous
        ? "i’m trying to find the words. will you hear me out?"
        : hint,
    };
  if (/\b(pippin|told you|what did (they|he|she))\b/.test(text))
    return {
      tone: "ask",
      reply: "i don’t know what pippin said to you. what did you hear?",
    };
  if (
    memory &&
    (tone === "ask" || /\b(then|and|it|that|more|huh)\b/.test(text))
  ) {
    const detail = perspective.mira[memory];
    return {
      tone: "ask",
      reply:
        previous?.reply === detail ? story.memories[memory].reaction : detail,
    };
  }
  if (tone === "ask")
    return {
      tone,
      reply:
        previous?.reply === hint
          ? "i think you might see it differently. do you want to hear my side?"
          : hint,
    };
  if (/\b(hey|hi|hello|yo)\b/.test(text))
    return { tone, reply: "hey. i’m here, just a little quiet tonight." };
  return {
    tone,
    reply: previous
      ? "hang on. do you mean what happened tonight?"
      : "i’m not sure i follow. could you say it another way?",
  };
}

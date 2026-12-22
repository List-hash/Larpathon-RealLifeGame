import { type Contact, type Friend, friend } from "./friends.ts";
import { type Story, type Topic, topics } from "./stories.ts";

export const tones = [
  "listen",
  "repair",
  "pressure",
  "ask",
  "unclear",
] as const;
export type Tone = (typeof tones)[number];
export type Move = {
  line: string;
  tone: Tone;
  topic?: Topic;
  opened?: boolean;
};
export type Turn = Move & {
  reply: string;
  live: boolean;
  gemini?: boolean;
  promised?: boolean;
};
export type Outcome = "open" | "left" | "talking";
export type Reply = { tone: Tone; reply: string };

function words(line: string) {
  return line
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Only what the player typed can bring a memory into the conversation.
function mentioned(story: Story, text: string) {
  return topics.find((topic) => story.memories[topic].pattern.test(text));
}

function isPressure(text: string) {
  const demand =
    /\b(just tell me|tell me (now|already|right now|or else)|answer me|stop (whining|crying|lying|it)|shut up|grow up|get over it|calm down)\b/;
  const accusation =
    /\b(youre|you are|are you|stop being|quit being) (being )?(so |too )?(dramatic|stupid|annoying|ridiculous|overreacting|sensitive)\b/;
  const dismissal =
    /\b(whatever(?! (you|u) (want|need|choose|decide)| it (takes|is))|you suck|fuck (off|you)|leave me alone|i hate you|no big deal|making (this|it) a big deal)\b/;
  const refusal =
    /\b(not (even )?sorry|i (really )?dont (want to |wanna )?(listen|hear|care)|im not listening|not my (fault|problem))\b/;
  const blame =
    /\byour fault\b/.test(text) &&
    !/\b(not|isnt|never|wasnt) (all )?your fault\b/.test(text);
  return (
    demand.test(text) ||
    accusation.test(text) ||
    dismissal.test(text) ||
    refusal.test(text) ||
    blame
  );
}

function interpret(story: Story, turns: Turn[], line: string): Move {
  const text = words(line);
  const topic = mentioned(story, text);
  const last = turns.at(-1);
  const acceptsInvitation =
    last?.reply === story.invitation &&
    /^(yes|yeah|yep|please|sure|of course|ok|okay|absolutely|go ahead|tell me|what)\b/.test(
      text,
    );
  const listen =
    /\b(listen(ing)?|here for (you|u)|(im|i am) here|i hear you|here with you|you can talk to me|take as long as you need|im all ears|you have my attention|hear you out|i care|i understand|(want to|wanna|like to) (talk|tell me)|whatever you (want|need)|take your time|no (rush|pressure)|if you want|you can tell me|help me understand|go on|tell me more|what do you need)\b/;
  const empathy =
    /\b(how (did|do|are|were) (you|u) (feel|feeling)|how (did|does) (it|that) (make you )?feel|what (did|does) (it|that) mean|that must (have|ve|be)|you (must have|needed me)|did (it|that) hurt|that sounds (hard|painful))\b/;
  const repair =
    /\b(sorry|sry|apologi[sz]e|my (bad|fault|mistake)|i (messed|screwed) up|i should(ve|nt)?|i let (you|u) down|i forgot|i broke|i hurt you|i was wrong|(ill|i will|i can|should i|can i|let me) (fix|correct|delete|remove|take|reprint|change|make|ask))\b/;
  const concern =
    /\b((whats|what is) (wrong|up|going on|the matter|on your mind)|how (was|did) (it|tonight|your day)|everything (okay|alright)|want to explain|is something going on|talk about it|what (is wrong|happened|did i|do you mean|was it)|how (are you|come)|did (something|anything|i)|are (you|u) (ok|okay|sure|mad|upset|alright|angry|sad)|you (ok|okay|sure|seem|sound)|why|upset|bothering|hurt|wrong|was it|is it|i missed|talk to me|can we talk)\b/;
  let tone: Tone = "unclear";
  if (isPressure(text)) tone = "pressure";
  else if (listen.test(text) || empathy.test(text) || acceptsInvitation)
    tone = "listen";
  else if (repair.test(text)) tone = "repair";
  else if (
    topic ||
    concern.test(text) ||
    /\bworry (about|abt) (what|wat)\b/.test(text)
  )
    tone = "ask";
  return { line, tone, topic };
}

export function progress(moves: Move[]) {
  let outcome: Outcome = "talking";
  let warned = false;
  let engaged = false;
  let previous = "";
  let memory = false;
  for (const move of moves) {
    if (outcome !== "talking") break;
    // A call saves the disclosure, never the spoken words used to earn it.
    if (move.opened) {
      outcome = "open";
      break;
    }
    if (move.tone === "unclear") continue;
    if (move.tone === "pressure") {
      if (warned) outcome = "left";
      warned = true;
      engaged = false;
      continue;
    }
    memory ||= !!move.topic;
    if (move.tone === "listen" || move.tone === "repair") {
      // Specific understanding can work immediately. A listener can also
      // reach the same point through a conversation, with no evidence.
      if (
        !warned &&
        (memory ||
          (engaged && move.tone === "listen" && previous !== words(move.line)))
      )
        outcome = "open";
      warned = false;
    }
    engaged = true;
    previous = words(move.line);
  }
  return { outcome, warned, engaged };
}

export function respond(
  story: Story,
  turns: Turn[],
  line: string,
  generated?: Reply,
): Turn {
  const move = interpret(story, turns, line);
  if (generated) {
    // A model can mistake a question about a photo or song for empathy.
    // Let the friend answer it before deciding the night on that basis.
    const earlyQuestion =
      move.tone === "ask" &&
      !progress(turns).engaged &&
      (generated.tone === "listen" || generated.tone === "repair");
    if (!earlyQuestion) move.tone = generated.tone;
  }
  const { outcome } = progress([...turns, move]);
  const last = turns.at(-1);
  let reply: string;
  if (outcome === "open") reply = story.confession;
  else if (outcome === "left")
    reply = "i asked you to stop. i’m leaving this chat. goodnight.";
  else if (move.tone === "pressure")
    reply = "please don’t push me. i’ll go if you keep doing that.";
  else if (
    turns.some((t) => t.promised) &&
    /\b(promise|agreed|remember|our call)\b/.test(words(line))
  )
    reply =
      "i remember what you promised. i’m counting on you to follow through.";
  else if (generated) reply = generated.reply;
  else if (move.tone === "unclear") {
    if (/^(hi|hey|hello|yo)\b/.test(words(line))) reply = "hey. still here.";
    else
      reply =
        last?.tone === "unclear"
          ? "can you say that another way?"
          : "i’m not sure what you mean?";
  } else if (move.tone === "listen" || move.tone === "repair")
    reply = story.invitation;
  else if (move.topic && move.topic !== last?.topic)
    reply = story.memories[move.topic].reaction;
  else reply = !last || last.tone === "unclear" ? story.hint : story.invitation;
  return { ...move, reply, live: !!generated };
}

export function askPippin(story: Story, turns: Turn[], line: string): Turn {
  return askFriend(story, turns, line, "Pippin");
}

export function askFriend(
  story: Story,
  turns: Pick<Turn, "reply">[],
  line: string,
  name: Friend,
): Turn {
  const text = words(line);
  const { witnessed, detail } = friend(story, name);
  const saw = turns.some((turn) => turn.reply === witnessed);
  const specific =
    story.memories.detail.pattern.test(text) ||
    (name === "June" && /\b(lamp|on air|broadcast|token)\b/.test(text)) ||
    (name === "Sol" && /\b(offcuts|padlock|scan|lost property)\b/.test(text));
  let reply: string;
  if (
    name === "June" &&
    /\b(side b|song requests?|through the wall)\b/.test(text)
  )
    reply =
      "I’ve got a stack of requests already. What song did you grow up hearing?";
  else if (name === "Sol" && /\b(bun|cinnamon|disposable camera)\b/.test(text))
    reply =
      "Pippin used almost the whole roll. Frame nineteen really is very good.";
  else if (name === "Pippin" && /\b(roof cat|rooftop|cat)\b/.test(text))
    reply =
      "Still won’t wave at my bus. Mira says I need to catch the first one!";
  else if (/\b(thanks|thank you|ty)\b/.test(text))
    reply =
      name === "June"
        ? "Sure. Back to the desk for me."
        : name === "Sol"
          ? "Of course. Let me know how it goes."
          : "Anytime! Hope you two are okay.";
  else if (specific || (saw && !turns.some((turn) => turn.reply === detail)))
    reply = detail;
  else if (saw)
    reply = "That’s all I know. You’ll have to ask Mira how she feels.";
  else if (
    mentioned(story, text) ||
    line.includes("?") ||
    /\b(mira|tonight|what|happened|tell me|saw|did you|loop|post|upset|how|why|anything|house light|sound check|offcuts|group shot|last frame|camera|requests|radio|crown|tokens)\b/.test(
      text,
    )
  )
    reply = witnessed;
  else
    reply =
      name === "June"
        ? "Hey, I’ve got a minute. What do you need?"
        : name === "Sol"
          ? "Hi! Is this about tonight?"
          : "Hey! Are you asking about Mira?";
  return { line, reply, tone: "ask", live: false };
}

export function replyTo(
  name: Contact,
  story: Story,
  turns: Turn[],
  line: string,
  ai?: Reply,
): Turn {
  if (name === "Mira") return respond(story, turns, line, ai);
  if (ai) return { line, tone: "ask", reply: ai.reply, live: true };
  return askFriend(story, turns, line, name);
}

// Recognizers often omit punctuation and split contractions or proper names.
export function spokenTurn(
  name: Contact,
  story: Story,
  turns: Turn[],
  spoken: string,
): Turn {
  const line = words(spoken)
    .replace(/\b(mirror|meera|myra)\b/g, "mira")
    .replace(/\b(i m|eye m)\b/g, "im")
    .replace(/\bi ll\b/g, "i will")
    .replace(/\b(what s|whats)\b/g, "what is")
    .replace(/\b(open mike|open mic)\b/g, "open mic");
  const short = line
    .replace(/^(?:(?:hey|hi|hello|um|uh|mira|sol|june|pippin)\s*)+\b/, "")
    .trim();
  const neutral = (reply: string): Turn => ({
    line,
    tone: "unclear",
    reply,
    live: false,
  });
  if (
    !short ||
    /^(?:can (?:you|u) hear me|are you there|is this working|hello|testing)(?: now| okay| alright| well)?$/.test(
      short,
    )
  )
    return neutral(
      name === "Mira"
        ? "yeah, i can hear you. i’m here."
        : name === "June"
          ? "Loud and clear. What’s up?"
          : name === "Sol"
            ? "Yep, I’m here. Go ahead."
            : "Hey! I can hear you just fine.",
    );
  if (name !== "Mira") return askFriend(story, turns, line, name);
  const previous = turns.at(-1);
  const turn = respond(story, turns, short);
  if (
    turn.tone === "ask" &&
    /^i (promise|swear)\b/.test(short) &&
    progress(turns).outcome === "talking"
  )
    return neutral("okay. i’m going to hold you to that.");
  if (
    turn.tone === "unclear" &&
    /\b(what (did you|do i) (say|promise)|do you remember|remind me|i (dont|do not) remember)\b/.test(
      line,
    )
  )
    return {
      ...turn,
      reply: story.memories.promise.reaction,
      topic: "promise",
      tone: "ask",
    };
  if (turn.tone === "unclear")
    return neutral(
      previous?.tone === "unclear"
        ? "i missed that. could you ask me about tonight?"
        : "sorry, i didn’t catch that. can you say it again?",
    );
  return turn;
}

export type ChatRequest = {
  night: string;
  previous: { line: string; reply: string }[];
  mentioned: Topic[];
  warned: boolean;
  move: { line: string; topic?: Topic };
};

export function requestFor(
  story: Story,
  turns: Turn[],
  line: string,
  gemini = false,
): ChatRequest {
  // A switch to live text must never upload the local conversation.
  const shared: Turn[] = [];
  for (const turn of turns.slice(-5)) {
    if (turn.live && !!turn.gemini === gemini) shared.push(turn);
    else shared.length = 0;
  }
  return {
    night: story.id,
    previous: shared.map(({ line, reply }) => ({ line, reply })),
    mentioned: [...new Set(shared.flatMap((turn) => turn.topic ?? []))],
    warned: progress(turns).warned,
    move: { line, topic: mentioned(story, words(line)) },
  };
}

export function validReply(value: unknown): value is Reply {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<Reply>;
  return (
    tones.some((tone) => tone === result.tone) &&
    typeof result.reply === "string" &&
    result.reply.trim().length > 0 &&
    result.reply.length <= 240
  );
}

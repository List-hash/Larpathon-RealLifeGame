import type { Source, Story } from "./stories";

export const tones = ["listen", "repair", "pressure", "ask"] as const;
export type Tone = (typeof tones)[number];
export type Move = { line: string; tone: Tone; clue?: Source };
export type Turn = Move & { reply: string };
export type Outcome = "open" | "left" | "talking";

export function connected(story: Story, sources: Iterable<Source>) {
  const found = new Set(sources);
  return story.connection.pair.every((source) => found.has(source));
}

export function progress(moves: Move[]) {
  let heard = false;
  let repaired = false;
  let pressure = 0;
  const discussed = new Set<Source>();
  for (const move of moves) {
    if (move.clue) discussed.add(move.clue);
    if (move.tone === "listen") heard = true;
    if (move.tone === "repair" && discussed.size) repaired = true;
    if (move.tone === "pressure") {
      pressure++;
      heard = false;
    }
  }
  const outcome: Outcome =
    pressure >= 2 ? "left" : heard && repaired ? "open" : "talking";
  return { heard, repaired, pressure, discussed, outcome };
}

export function choices(story: Story, turns: Turn[], pins: Source[]): Move[] {
  const state = progress(turns);
  if (state.outcome !== "talking") return [];
  const lines: Move[] = [];
  const clue = pins.find((source) => !state.discussed.has(source));
  if (clue) lines.push({ clue, tone: "ask", line: story.clues[clue].line });
  if (state.discussed.size && !state.repaired) {
    lines.push({
      tone: "repair",
      line: connected(story, state.discussed)
        ? story.connection.apology
        : story.apology,
    });
  }
  if (!state.heard) {
    lines.push({
      tone: "listen",
      line: state.pressure
        ? "I’m sorry for pushing. I’m here to listen."
        : state.discussed.size
          ? "I’d like to hear how it felt, if you want to tell me."
          : "You sound a little off. I’m here if you want to talk.",
    });
  }
  if (!state.discussed.size && !clue) {
    lines.push({
      tone: "ask",
      line: turns.length
        ? "Can you help me understand what I missed?"
        : "Did something happen earlier?",
    });
  }
  lines.push({
    tone: "pressure",
    line: state.pressure
      ? "Whatever. You’re making this a big deal."
      : "Can’t you just tell me what’s wrong?",
  });
  return lines;
}

export function respond(
  story: Story,
  turns: Turn[],
  move: Move,
  generated?: string,
): Turn {
  const state = progress([...turns, move]);
  let reply: string;
  if (state.outcome === "open") reply = story.confession;
  else if (state.outcome === "left")
    reply = "i can’t do this right now. goodnight.";
  else if (generated) reply = generated;
  else if (move.clue) reply = story.clues[move.clue].reaction;
  else if (move.tone === "pressure")
    reply = "please don’t push me. i’ll go if you keep doing that.";
  else if (move.tone === "repair")
    reply = "thanks. it’s hard to say the rest of it out loud.";
  else if (move.tone === "listen")
    reply = state.discussed.size
      ? "i want you to understand why that mattered to me"
      : "i know. i just thought you’d remember.";
  else reply = story.hint;
  return { ...move, reply };
}

export type ChatRequest = {
  night: string;
  previous: Turn[];
  mentioned: Source[];
  pressure: number;
  move: { line: string; tone?: Tone; clue?: Source };
};

export function requestFor(
  story: Story,
  turns: Turn[],
  move: ChatRequest["move"],
): ChatRequest {
  const { discussed, pressure } = progress(turns);
  return {
    night: story.id,
    previous: turns.slice(-5),
    mentioned: [...discussed],
    pressure,
    move,
  };
}

export type Reply = { tone: Tone; reply: string };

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

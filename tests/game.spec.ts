import { expect, test } from "@playwright/test";
import { askPippin, progress, respond, type Turn } from "../src/game";
import { stories, topics } from "../src/stories";

const examples = {
  booth: [
    "Was this our tradition?",
    "You wanted a picture?",
    "I cut out the blurry one.",
  ],
  encore: [
    "You were nervous?",
    "How was the open mic?",
    "Was that chair for me?",
  ],
  echo: ["Was this just between us?", "Who shared it?", "Is that a padlock?"],
  print: [
    "Did your mum get one?",
    "You drew the waves.",
    "Where’s your credit?",
  ],
};

for (const story of stories) {
  test(`${story.name} accepts questions about any memory and needs no discoveries`, () => {
    const leads = examples[story.id as keyof typeof examples];
    topics.forEach((topic, i) => {
      const line = leads[i] ?? "";
      const first = respond(story, [], line);
      expect(first.reply).toBe(story.memories[topic].reaction);
      expect(respond(story, [first], "I'm listening.").reply).toBe(
        story.confession,
      );
      expect(respond(story, [], `${line} I’m sorry.`).reply).toBe(
        story.confession,
      );
    });

    const first = respond(story, [], "What happened?");
    expect(first.reply).toBe(story.hint);
    const open = respond(story, [first], "I’m here to listen.");
    expect(open.reply).toBe(story.confession);
    expect(progress([first, open]).outcome).toBe("open");

    const invitation = respond(story, [], "Wanna tell me?");
    expect(invitation.reply).toBe(story.invitation);
    expect(respond(story, [invitation], "yes!").reply).toBe(story.confession);
  });

  test(`${story.name} lets the player respect a boundary or push past it`, () => {
    const warning = respond(story, [], "Can’t you just tell me?");
    expect(warning.reply).toContain("please don’t push");
    const unclear = respond(story, [warning], "🍌");
    const turns = [warning, unclear];
    expect(progress(turns)).toMatchObject({ warned: true, outcome: "talking" });
    const left = respond(story, turns, "Whatever", {
      tone: "pressure",
      reply: "This must not replace the ending",
    });
    expect(left.reply).toContain("i’m leaving");
    expect(progress([...turns, left]).outcome).toBe("left");
    const repair = respond(story, turns, "Sorry for pushing.");
    turns.push(repair);
    expect(progress(turns)).toMatchObject({
      warned: false,
      outcome: "talking",
    });
    expect(respond(story, turns, "I can listen.").reply).toBe(story.confession);
  });

  test(`${story.name} gives Pippin a limited perspective and no ending`, () => {
    const turns: Turn[] = [];
    for (const line of [
      "What happened?",
      "Tell me more",
      "Just tell me!",
      "Whatever!",
    ]) {
      turns.push(askPippin(story, turns, line));
    }
    expect(turns[0]?.reply).toBe(story.pippin.witnessed);
    expect(turns[1]?.reply).toBe(story.pippin.detail);
    expect(progress(turns).outcome).toBe("talking");
    expect(turns.map((t) => t.reply)).not.toContain(story.confession);
  });
}

test("unclear messages, repeated apologies and misunderstood intent do not decide an ending", () => {
  const story = stories[0];
  const turns: Turn[] = [];
  for (const line of ["huh", "sorry", "sorry", "whatever you need"]) {
    const turn = respond(story, turns, line);
    expect(turn.tone).not.toBe("pressure");
    turns.push(turn);
    if (line === "sorry") expect(progress(turns).outcome).toBe("talking");
  }
  for (const line of [
    "Stop being so hard on yourself",
    "It's not your fault",
    "Whatever you want",
  ]) {
    expect(respond(story, [], line).tone).not.toBe("pressure");
  }
  for (const line of [
    "I'm not sorry I missed your show",
    "I don’t want to listen",
  ]) {
    expect(respond(story, [], line).tone).toBe("pressure");
  }
});

test("a casual question cannot win on the model's tone label alone", () => {
  const story = stories.find((s) => s.id === "booth");
  if (!story) throw new Error("Missing booth story");
  const first = respond(story, [], "Did you like any of the booth photos?", {
    tone: "listen",
    reply: "i liked that last one.",
  });
  expect(first.reply).toBe("i liked that last one.");
  expect(progress([first]).outcome).toBe("talking");
  expect(respond(story, [first], "Tell me more.").reply).toBe(story.confession);
});

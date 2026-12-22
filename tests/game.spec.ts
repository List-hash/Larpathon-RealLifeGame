import { expect, test } from "@playwright/test";
import { choices, progress, respond, type Turn } from "../src/game";
import { sources, stories } from "../src/stories";

for (const story of stories) {
  test(`${story.name} supports every lead, a recovery, and both endings`, () => {
    for (const source of sources) {
      const turns: Turn[] = [];
      function pick(line: string) {
        const available = choices(story, turns, [source]);
        const move = available.find((option) => option.line === line);
        if (!move) throw new Error(`No choice for ${line}`);
        turns.push(respond(story, turns, move));
      }
      pick(story.clues[source].line);
      pick("Can’t you just tell me what’s wrong?");
      expect(progress(turns).outcome).toBe("talking");
      const exit = choices(story, turns, [source]).find(
        (move) => move.tone === "pressure",
      );
      if (!exit) throw new Error("No way to leave");
      const lost = [
        ...turns,
        respond(
          story,
          turns,
          exit,
          "A generated reply cannot override an ending",
        ),
      ];
      expect(progress(lost).outcome).toBe("left");
      expect(choices(story, lost, [source])).toEqual([]);
      pick("I’m sorry for pushing. I’m here to listen.");
      pick(story.apology);
      expect(progress(turns).outcome).toBe("open");
      expect(turns.at(-1)?.reply).toBe(story.confession);
      expect(choices(story, turns, [source])).toEqual([]);
    }
  });

  test(`${story.name} unlocks a specific repair after both connected clues are mentioned`, () => {
    const turns: Turn[] = [];
    const pair = story.connection.pair;
    for (const clue of pair) {
      const reply = choices(story, turns, pair).find(
        (move) => move.clue === clue,
      );
      if (!reply) throw new Error("Clue is unavailable");
      turns.push(respond(story, turns, reply));
    }
    expect(choices(story, turns, pair)).toContainEqual({
      tone: "repair",
      line: story.connection.apology,
    });
  });
}

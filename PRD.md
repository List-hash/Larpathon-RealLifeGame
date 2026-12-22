# It's Fine

## Premise

Your friend Mira insists “it’s fine.” You suspect you missed something. At your own fictional desktop, look back through yesterday’s chat, compare a social post with a photo, and decide what to say. The player wins when Mira opens up and loses when she leaves the chat.

This is a single-player browser game. The pleasure is in rereading an ordinary line and realizing what it meant to the person who sent it.

## What the player does

1. **Read the room.** Start in Messages. Mira’s two short replies set the mood. The Night menu can start any of three independent stories.
2. **Follow a lead.** Check an earlier promise, open a comment on Loop, or inspect a marked detail in a picture. Switch apps freely. There is no countdown.
3. **Save an observation.** Save a clue to Notes. This surfaces a specific reply in Messages without sending it. One relevant clue is enough to reach a win.
4. **Choose the words.** Select a written reply or, with Gemini configured, write a message and optionally attach a saved clue. A player should know exactly what they are sending.
5. **Listen and respond.** A clue changes the subject of the conversation. Taking responsibility and making room for Mira to speak can earn her trust. Pushing too hard can end the chat.
6. **Play again.** Replay clears the run. Next night starts a different story and cycles back to the first after the third.

## The desktop

| App      | Player action                                                                 | Why it matters                                                                                                         |
| -------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Messages | Toggle Earlier and Tonight. Choose a line or write one.                       | The earlier conversation establishes what Mira expected. All consequential choices happen here.                        |
| Loop     | Check who posted, read the caption and expand the comment.                    | A bystander can reveal a detail the player overlooked or misunderstood.                                                |
| Files    | Read a note, open the original image and inspect marked details.              | The context of the photo can change the meaning of the public version. Some details just add texture.                  |
| Notes    | Review clues by source, bring one back to Messages and look for a connection. | The player can distinguish saved observations from clues already discussed. Related evidence reveals an extra insight. |

On wide screens keep Messages open next to a second app. On phones use a bottom app switcher with one window at a time. Preserve conversation state, saved clues and unfinished drafts while switching apps. All accounts, files, timestamps and photos are part of the story. No access to real messages or user files is needed.

## Current stories

These are the first three playable scenarios. Names, dialogue and artwork can change during playtesting. This section contains spoilers.

| Night                 | What went wrong                   | Connection to uncover                                           | What matters to Mira                                        |
| --------------------- | --------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| 01 · After the encore | You missed her first performance. | Yesterday's promise and the scarf on the chair in Files         | She counted on seeing a familiar face when she was nervous. |
| 02 · On repeat        | You shared a private recording.   | The request in Messages and the comment about her laugh on Loop | She trusted you with an imperfect version of herself.       |
| 03 · In the margins   | A poster lost her art credit.     | The public caption on Loop and the uncropped original in Files  | She wanted her mum to see her first published credit.       |

Saving the matching pair reveals the connection in Notes. Discussing both before apologizing unlocks more specific wording. A win after discussing both includes a follow-up from Mira. Players can reach either ending without finding every clue.

## Conversation rules

| Action                             | Effect                                                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Read, inspect, save or switch apps | No change to Mira’s willingness to talk.                                                                       |
| Mention a saved clue               | Mira can react to that particular memory. The game records the source as discussed.                            |
| Listen                             | Make space for Mira to talk. This can happen before or after discussing a clue.                                |
| Repair                             | Take responsibility once a clue is part of the conversation. An attached clue counts on the same turn.         |
| Ask                                | Invite a response or a hint. The player can still look around.                                                 |
| Pressure                           | The first push breaks the listening step and gives the player a chance to recover. A second push ends the run. |

**Win.** Once the player has listened and taken responsibility for a specific incident, Mira explains the hurt in her own words. The conversation can end with a problem still to solve.

**Loss.** After the second instance of pressure, Mira says goodnight and leaves. The status changes to Offline. Taking time to read, switching apps or closing the page never counts as pressure.

Endings stop further replies. A run is kept in memory. Reloading the page, restarting or changing nights clears it.

## How Gemini fits

- The server gives Gemini the opening, a writing hint, the latest player line, up to five recent exchanges, prior pressure and facts already brought into the conversation. It leaves out unmentioned clues and the written ending.
- Gemini writes Mira’s next short message in character. For a custom line it also proposes one of four tones. Written options have fixed tones, so their outcomes remain reproducible.
- The local game applies the rules above. It owns clue discovery, the outcome and final lines. Generated text is displayed as plain chat content.
- With a blank key, the full written game works locally. When generation fails, written choices use a matching authored response. A failed custom turn leaves the draft intact without changing the story.
- The first release targets a local single player. A hosted version needs an authenticated server endpoint, per-player limits and a cost budget before enabling Gemini for public traffic.

## Acceptance criteria

- [x] Each night supports a complete route from a clue to either ending with written choices.
- [x] All three clue sources can be explored and saved. Notes distinguishes saved and discussed clues.
- [x] Players can return from earlier messages to the same decision.
- [x] A pending reply prevents duplicate sends. Replay and switching nights reset the run.
- [x] Desktop and phone layouts support keyboard or touch interaction, named controls, visible focus, speaker labels and text alternatives for clues.
- [x] Simulated Gemini outcomes include valid replies, failed calls and invalid model output.
- [ ] Playtest live Gemini responses across the three nights with an owner-supplied key. Check whether indirect apologies, sarcasm and pauses read naturally.
- [ ] Observe a first-time player. Can they explain why the clue mattered and describe a different way the conversation could have gone?

See [the feature and story ideas](IDEAS.md) for future experiments.

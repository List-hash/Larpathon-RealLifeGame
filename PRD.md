# It's Fine

## Premise

Your friend is clearly upset. Every time you ask, they say “it’s fine.” You can scroll back through old conversations, work out what you missed, and choose what to say next.

**It's Fine** is a single-player narrative game played in a browser. The player wins when their friend opens up and loses when their friend leaves the chat.

## Player experience

The player should feel the hesitation of typing a reply to someone they care about. A line that seemed ordinary yesterday should read differently after today's “it’s fine.” Remembering a detail should help the player make a thoughtful choice.

## First playable version

The proposed first version follows one conversation with one friend. It uses written dialogue and a small set of reply choices, so each possible path can be played and reviewed.

1. **Read the latest messages.** The friend says everything is fine, but a change in tone suggests otherwise.
2. **Look back.** The player can revisit older messages at any decision point. Returning to the current chat preserves the conversation and available replies.
3. **Choose a reply.** The selected text appears in the thread once. The friend's response reflects the choice and what has already been said.
4. **Follow the conversation.** The player can keep reading and replying until the friend opens up or leaves.
5. **Replay.** Either ending offers a fresh start with the original messages and choices.

### Writing and choices

- Include at least one earlier exchange that helps explain the friend's reaction. A player should be able to point to the relevant message afterward.
- Make choices sound like plausible things a friend might actually type. Show the exact words the player will send.
- Give the friend room to react. Acknowledging something specific, dismissing it, and pushing for an answer should have different consequences.
- Let the friend choose to share. Opening up is enough to win, even if the problem remains unresolved.
- Keep the player in control of pacing. Reading history and taking time to reply have no penalty.

### Endings

| Outcome | What happens in the chat                                                   |
| ------- | -------------------------------------------------------------------------- |
| Win     | The friend explains what upset them in their own words.                    |
| Loss    | The friend leaves the chat. A visible departure message ends the exchange. |

Both endings stop new replies and offer replay. Closing the page or reviewing history never counts as a loss.

## Delivery and accessibility

- Support a phone in portrait orientation and a desktop browser. Keep long messages readable and controls reachable.
- Make history, reply choices, and replay operable by keyboard and touch. Provide visible focus and clear speaker labels.
- Distinguish new messages and endings with text as well as visual cues. Respect reduced motion preferences.
- Keep the first version local to the browser. It needs no account, server-side chat, or access to the player's real messages.

## Acceptance checks for the first playable version

- [ ] A new player can start a conversation and identify the mismatch between the friend's tone and words.
- [ ] The player can find a relevant clue in history and return to the same unanswered message.
- [ ] Two different replies at a decision point produce meaningfully different reactions.
- [ ] One reproducible path reaches each ending. Every non-ending scene offers a way forward.
- [ ] Rapid clicks or key presses cannot send the same choice twice.
- [ ] Replay clears the previous run, including any choices or clues recorded during it.
- [ ] A player can complete both paths on a phone and with a keyboard on desktop.

## Decisions for the first story

The friend's name, the incident, the clues, and the final wording of each branch are open. The first writing task is to draft the older exchange alongside the two endings, then connect them with choices.

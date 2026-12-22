export const topics = ["promise", "event", "detail"] as const;
export type Topic = (typeof topics)[number];

type Memory = {
  pattern: RegExp;
  fact: string;
  reaction: string;
};

type History = [string, string, string];

export type Story = {
  id: string;
  name: string;
  date: string;
  opener: string;
  history: History;
  post: {
    owner: string;
    handle: string;
    caption: string;
    comment: string;
    time: string;
    alt: string;
  };
  file: {
    name: string;
    alt: string;
    detail: string;
    sidecar: string;
    memo: string;
  };
  memories: Record<Topic, Memory>;
  pippin: {
    history: History;
    opener: string;
    witnessed: string;
    detail: string;
  };
  hint: string;
  invitation: string;
  confession: string;
};

export const stories: [Story, ...Story[]] = [
  {
    id: "encore",
    name: "After the encore",
    date: "Fri, 18 Oct",
    opener: "How was tonight? Sorry, I lost track of time.",
    history: [
      "first time playing my own song in front of people. actually shaking",
      "I’ll be there at seven. Save me the seat by the lamp?",
      "already put my scarf on it. if i panic i’m just going to look at you",
    ],
    post: {
      owner: "The Lantern",
      handle: "@lantern.cafe",
      time: "8:14 pm",
      caption:
        "Our little stage was full of firsts tonight. Thanks for closing the set, Mira!",
      comment: "did anyone pick up a pink scarf from the empty chair up front?",
      alt: "A mic under warm lights and a pink scarf draped over a front-row chair.",
    },
    file: {
      name: "front-row.png",
      alt: "The stage after the show, with a microphone and a chair beside a lamp.",
      detail:
        "8:03 pm · Sent by Mira after the last song. The scarf is still on the chair by the lamp.",
      sidecar: "setlist.txt",
      memo: "Open mic at The Lantern. Doors at 7. Mira closes with an original at 7:55. Ask for a recording tomorrow.",
    },
    memories: {
      promise: {
        pattern:
          /\b(promise[ds]?|seven|7|nervous|scared|show up|be there|let you down|didnt come|wasnt there|didnt make it|waiting|late|stood you up)\b/,
        fact: "The player promised to be there at seven so Mira could look at them if she got nervous.",
        reaction: "i kept looking up when the door opened",
      },
      event: {
        pattern:
          /\b(song|set|lantern|cafe|gig|show|stage|concert|open mic|performance|performing|missed|verse|playing|sang)\b/,
        fact: "Mira closed the open mic with her first original song. The player missed it.",
        reaction: "i thought maybe you’d make it for the last verse",
      },
      detail: {
        pattern: /\b(chair|seat|scarf|lamp|front row)\b/,
        fact: "Mira left her scarf on a front-row seat for the player until after the show.",
        reaction: "i saved it even after they started packing up",
      },
    },
    pippin: {
      history: [
        "Is the Lantern still doing that awful cinnamon coffee?",
        "The one that tastes like candles? Yep.",
        "Excellent. See you there tomorrow!",
      ],
      opener: "Just got home. My ears are STILL ringing.",
      witnessed:
        "Mira played last. Every time the door opened she looked up, even in the middle of the song.",
      detail:
        "I tried to sit by the lamp and she said the seat was taken. Her pink scarf was still there when we left.",
    },
    hint: "do you remember what you said when i told you i was nervous?",
    invitation:
      "i kept thinking about that seat by the lamp. can i tell you something a bit embarrassing?",
    confession:
      "i was scared to play that song. i thought if i could see you, i’d be okay. then i looked up and all i could see was my stupid pink scarf. it hurt.",
  },
  {
    id: "echo",
    name: "On repeat",
    date: "Sat, 26 Oct",
    opener: "Everyone loves your demo! Did you see the comments?",
    history: [
      "i’ve never let anyone hear this version before",
      "You can trust me. Just between us.",
      "even the bit where i laugh in the middle? especially that bit please",
    ],
    post: {
      owner: "You",
      handle: "@nightbus",
      time: "6:32 pm",
      caption:
        "Can’t stop playing this little voice memo from Mira. Headphones on!",
      comment:
        "the laugh at the end of the first verse is my favourite part. sending this to the group!",
      alt: "A pink cassette with a little hand-drawn heart and a pair of headphones.",
    },
    file: {
      name: "demo-cover.png",
      alt: "A cassette with two stickers. Headphones sit beside it.",
      detail:
        "Yesterday · Shared by Mira with one person. Original album name “for your ears only”.",
      sidecar: "tracklist.txt",
      memo: "Take 01. Scratch vocal with the laugh. Take 02. Instrumental. Ask Mira which version, if any, she wants to put out.",
    },
    memories: {
      promise: {
        pattern:
          /\b(promise[ds]?|between us|just (me|us)|only me|permission|consent|trust(ed)?|secret|without asking)\b/,
        fact: "The player promised the voice memo would stay between the two of them.",
        reaction: "i sent it because i thought you meant that",
      },
      event: {
        pattern:
          /\b(demo|laugh(ing)?|share[ds]?|sharing|song|recording|group|post(ed|ing)?|voice memo|take it down|delete|remove)\b/,
        fact: "The player posted the demo. Someone shared the part with Mira’s laugh with the group.",
        reaction: "someone just sent me a voice note doing the laugh back",
      },
      detail: {
        pattern: /\b(lock|padlock|private|ears only|album|cassette|sticker)\b/,
        fact: "Mira marked the demo cover with a little lock. The album was private.",
        reaction: "i thought the little lock made it pretty clear",
      },
    },
    pippin: {
      history: [
        "You left your headphones here AGAIN.",
        "Hang onto them until Saturday?",
        "Sure, but they’re getting their own shelf at this rate.",
      ],
      opener: "Has the group chat been this busy all day??",
      witnessed:
        "I sent your Loop post to the group. We all heard Mira’s song. I thought it was out already?",
      detail:
        "They keep replaying the bit where she laughs. I have no idea if she’s seen the messages.",
    },
    hint: "did you read the message i sent with the recording?",
    invitation:
      "everyone keeps saying they like the laugh. can i tell you why that feels weird?",
    confession:
      "i was proud enough to let you hear it. i wasn’t ready for everyone to hear me mess up and laugh. i need to know i can send you things just for you.",
  },
  {
    id: "print",
    name: "In the margins",
    date: "Sun, 3 Nov",
    opener: "The posters are up! Did you get one?",
    history: [
      "finally finished drawing all those waves. my wrist is toast",
      "You did the art, I set the type. Both names at the bottom.",
      "my first printed credit! saving one for my mum",
    ],
    post: {
      owner: "You",
      handle: "@nightbus",
      time: "5:47 pm",
      caption:
        "First run of my new poster for the Tidepool festival. See you at the pier!",
      comment: "you drew that whole ocean yourself? you should sell prints!",
      alt: "A festival poster of a blazing sunset over blue waves with the bottom edge trimmed off.",
    },
    file: {
      name: "tidepool-original.png",
      alt: "The full poster has a paper strip with two signatures at the bottom.",
      detail:
        "Original export · The strip below the waves reads “Illustration by Mira / Lettering by Nightbus”.",
      sidecar: "print-order.txt",
      memo: "Tidepool. 80 copies, trim to edge. Order placed from the Nightbus account. Reprints available Monday.",
    },
    memories: {
      promise: {
        pattern:
          /\b(promise[ds]?|both (our )?names|mum|mom|mother|first print)\b/,
        fact: "The player promised both names would be on Mira’s first printed artwork.",
        reaction: "i told my mum to look for mine",
      },
      event: {
        pattern:
          /\b(poster[s]?|art(ist|work)?|drawing|drew|caption|post(ed)?|waves|ocean|tidepool|festival|comment)\b/,
        fact: "The player’s caption made people think they drew Mira’s waves.",
        reaction: "i saw that comment. i waited for you to correct it",
      },
      detail: {
        pattern:
          /\b(credit(ed)?|name|signature|cropp?ed|crop|margin|cut off|trim(med)?|illustration|reprint|bottom|left (you|it) off)\b/,
        fact: "The original has Mira’s illustration credit. The printed crop lost it.",
        reaction: "yeah. all those hours and the last inch is gone",
      },
    },
    pippin: {
      history: [
        "Do the stalls at the pier take cash?",
        "They do. Why?",
        "Festival snacks. I’m planning ahead.",
      ],
      opener: "Just walked past the new festival posters!",
      witnessed:
        "I saw Mira showing her mum one of the posters. They stood there looking at the bottom for ages.",
      detail:
        "I couldn’t find either of your names on it. Your post made me think you did all the art. Did I get that wrong?",
    },
    hint: "compare the version i sent with the one you posted",
    invitation:
      "i took mum to see the poster today. do you want to know what she said?",
    confession:
      "i’ve never had my name on something in a shop before. i took my mum to see it and she asked which bit was mine. i felt invisible.",
  },
  {
    id: "booth",
    name: "One more frame",
    date: "Sat, 9 Nov",
    opener: "I posted the three good ones. Did you get the strip?",
    history: [
      "remember our first pier photo? we had to share one paper crown",
      "Same booth, same crown, every year. Just us.",
      "one more for the wall before they close for winter?",
    ],
    post: {
      owner: "You",
      handle: "@nightbus",
      time: "8:20 pm",
      caption:
        "Closing night at the pier. Cut out the blurry one. Everyone looks great in these three!",
      comment: "where did the one with the flying crown go?",
      alt: "Three booth pictures of four friends. A paper crown moves from head to head.",
    },
    file: {
      name: "pier-strip.png",
      alt: "Three group pictures above a blurred fourth frame with two people sharing a paper crown.",
      detail:
        "7:12 pm · Uncut scan from Sol. Four flashes, with only two faces in the last picture.",
      sidecar: "booth.txt",
      memo: "Pier booth, one token per strip. Ask Sol to send the scan. Winter closure starts tomorrow. Keep a copy for Mira’s wall.",
    },
    memories: {
      promise: {
        pattern:
          /\b(tradition|every year|just us|always|annual|wall|promise[ds]?|first (photo|picture))\b/,
        fact: "Every year the player and Mira take a booth picture together for her wall.",
        reaction: "i left a space on my wall for this year",
      },
      event: {
        pattern:
          /\b(photo[s]?|picture[s]?|booth|pier|strip|frame[s]?|token[s]?|group|posted|everyone)\b/,
        fact: "The player posted three group photos. The booth closed after the last strip.",
        reaction: "i love our friends. i just wanted one without everyone else",
      },
      detail: {
        pattern:
          /\b(blur(ry|red)?|crown|fourth|uncut|smudged|two of us|cut out|cropped)\b/,
        fact: "The blurry fourth frame is the only one with just the player and Mira sharing the paper crown.",
        reaction:
          "i was trying to get the crown over both our heads when it flashed. did sol send you that one?",
      },
    },
    pippin: {
      history: [
        "Only four fit in the booth. I’ll stand guard.",
        "Could you get a picture of us going in?",
        "Absolutely. I have a very steady hand.",
      ],
      opener: "I have a very impressive photo of my own elbow.",
      witnessed:
        "Mira kept looking for a spare token after the last flash. We were all out.",
      detail:
        "She had the paper crown tucked in her pocket. She said you two used it every year.",
    },
    hint: "do you still have the one you cut out?",
    invitation: "can i tell you why i wanted that silly picture?",
    confession:
      "it’s the only one of just us. we’ve got one for every year we’ve been friends. i thought maybe you didn’t want to do that anymore. can we print the blurry one too?",
  },
];

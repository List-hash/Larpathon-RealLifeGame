export const sources = ["history", "loop", "files"] as const;
export type Source = (typeof sources)[number];

export const sourceNames = {
  history: "Old messages",
  loop: "Loop",
  files: "Files",
};

type Clue = {
  title: string;
  note: string;
  line: string;
  reaction: string;
};

type Detail = {
  name: string;
  x: number;
  y: number;
  description?: string;
};

export type Story = {
  id: string;
  name: string;
  date: string;
  opener: string;
  history: [string, string, string];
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
    spots: Detail[];
    sidecar: string;
    memo: string;
  };
  clues: Record<Source, Clue>;
  connection: {
    pair: [Source, Source];
    insight: string;
    apology: string;
    followUp: string;
  };
  hint: string;
  apology: string;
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
      spots: [
        {
          name: "Microphone",
          x: 42,
          y: 40,
          description: "Mira finally got the tall mic stand she asked for.",
        },
        { name: "Pink scarf", x: 65, y: 77 },
      ],
      detail:
        "8:03 pm · Sent by Mira after the last song. The scarf is still on the chair by the lamp.",
      sidecar: "setlist.txt",
      memo: "Open mic at The Lantern. Doors at 7. Mira closes with an original at 7:55. Ask for a recording tomorrow.",
    },
    clues: {
      history: {
        title: "A promise at seven",
        note: "I said I’d be the face Mira could look for if she got nervous.",
        line: "I said I’d be there at seven. I let you down.",
        reaction: "i kept looking up when the door opened",
      },
      loop: {
        title: "The empty chair",
        note: "Someone found Mira’s scarf on an empty front-row chair after the show.",
        line: "That empty chair in the café post… was it for me?",
        reaction: "yeah. i saved it even after they started packing up",
      },
      files: {
        title: "A photo after the set",
        note: "Mira photographed the reserved seat after the last song.",
        line: "I just saw your photo. You kept my seat all night.",
        reaction: "i thought maybe you’d make it for the last verse",
      },
    },
    connection: {
      pair: ["history", "files"],
      insight:
        "The scarf marked the seat I promised to take. Mira left it there until the song was over.",
      apology:
        "I’m sorry you had to look at that scarf when I promised you’d see me.",
      followUp: "if you’re still up, i could play it for you now?",
    },
    hint: "do you remember what you said when i told you i was nervous?",
    apology: "I’m sorry I missed your first set. I should’ve called.",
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
      spots: [
        { name: "Padlock sticker", x: 68, y: 31 },
        {
          name: "Headphones",
          x: 10,
          y: 40,
          description:
            "The same lavender headphones we picked out last summer.",
        },
      ],
      detail:
        "Yesterday · Shared by Mira with one person. Original album name “for your ears only”.",
      sidecar: "tracklist.txt",
      memo: "Take 01. Scratch vocal with the laugh. Take 02. Instrumental. Ask Mira which version, if any, she wants to put out.",
    },
    clues: {
      history: {
        title: "Just between us",
        note: "I promised the voice memo would stay between the two of us.",
        line: "I promised you that recording would stay between us.",
        reaction: "i sent it because i thought you meant that",
      },
      loop: {
        title: "Someone shared it",
        note: "A listener has already passed the rough recording to the group.",
        line: "The demo’s being shared. I never asked if that was okay.",
        reaction: "someone just sent me a voice note doing the laugh back",
      },
      files: {
        title: "A private album",
        note: "The demo cover came from Mira’s album for one listener.",
        line: "You marked the demo private. I missed that.",
        reaction: "i thought the little lock made it pretty clear",
      },
    },
    connection: {
      pair: ["history", "loop"],
      insight:
        "The very moment Mira asked me to keep private is the one people keep passing around.",
      apology:
        "You trusted me with that laugh. I’m sorry. I’ll take it down and ask the group to delete it.",
      followUp: "can you stay here while i work out what to say to the group?",
    },
    hint: "did you read the message i sent with the recording?",
    apology: "I’m sorry. I’ll take it down and ask people to delete it.",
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
      spots: [
        {
          name: "Ocean",
          x: 23,
          y: 53,
          description:
            "There are tiny white flecks of sea foam in the waves. Mira drew every one.",
        },
        { name: "Bottom margin", x: 93, y: 85 },
      ],
      detail:
        "Original export · The strip below the waves reads “Illustration by Mira / Lettering by Nightbus”. The printed crop lost that strip.",
      sidecar: "print-order.txt",
      memo: "Tidepool. 80 copies, trim to edge. Order placed from the Nightbus account. Reprints available Monday.",
    },
    clues: {
      history: {
        title: "A copy for her mum",
        note: "I promised both names would be on Mira’s first printed artwork.",
        line: "I promised both our names would be on that poster.",
        reaction: "i told my mum to look for mine",
      },
      loop: {
        title: "The wrong artist",
        note: "My caption made it sound like I drew the entire poster.",
        line: "My post made people think I drew your waves.",
        reaction: "i saw that comment. i waited for you to correct it",
      },
      files: {
        title: "Cut off in print",
        note: "The original has Mira’s illustration credit. The printed crop lost it.",
        line: "I checked the original. Your credit got cut off.",
        reaction: "yeah. all those hours and the last inch is gone",
      },
    },
    connection: {
      pair: ["loop", "files"],
      insight:
        "The crop hid Mira’s signature. My caption gave everyone the wrong artist.",
      apology:
        "I’m sorry I took credit for your waves. I’ll correct the caption and get the posters reprinted.",
      followUp: "i’d like to be the one to give mum the new copy.",
    },
    hint: "compare the version i sent with the one you posted",
    apology: "I’m sorry. I’ll correct the post and fix the print run.",
    confession:
      "i’ve never had my name on something in a shop before. i took my mum to see it and she asked which bit was mine. i felt invisible.",
  },
];

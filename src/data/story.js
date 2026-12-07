// The story: five days at Sbitar 36, an old public hospital the ministry wants to close.
// Pure data + small functions of the career state. Lines: { who, text, choices?, if? }.

export const PEOPLE = {
  you: { name: 'You', art: null },
  khadija: { name: 'Nurse Khadija', art: 'npc-nurse', look: 'khadija', voice: { pitch: 1.15 } },
  chief: { name: 'Dr. Benjelloun, chief of surgery', art: 'npc-chief', look: 'chief', voice: { pitch: 0.75, rate: 0.95 } },
  reda: { name: 'Reda, Salma’s brother', art: 'npc-reda', look: 'reda', voice: { pitch: 1.05, rate: 1.12 } },
  fatima: { name: 'Mrs. Fatima, Omar’s mother', art: 'npc-mother', look: 'fatima', voice: { pitch: 1.1 } },
  abdellah: { name: 'Hajj Abdellah', art: 'npc-fisherman', look: 'abdellah', voice: { pitch: 0.7, rate: 0.9 } },
  inspector: { name: 'Inspector Lahlou, Ministry of Health', art: 'npc-inspector', look: 'inspector', voice: { pitch: 0.85 } },
  paramedic: { name: 'Youssef, paramedic', art: null, look: 'paramedic', voice: { pitch: 0.95, rate: 1.1 } },
  bystander: { name: 'Bystander', art: null, voice: { pitch: 1.2, rate: 1.2 } }
};

const P = (name, age, story) => ({ name, age, story });

/** Story days 1..5. After day 5 the game continues in free play. */
export const DAYS = {
  1: {
    title: 'Day 1 · The new resident',
    morning: 'Your first day at Sbitar 36, the oldest public hospital in Dar Lbida. Don’t be late.',
    missions: [{ caseId: 'arm', patient: P('Yassine', 24, 'cut his arm on a broken window') }],
    arrive: ({ late }) => [
      { who: 'khadija', text: late ? 'You’re the new resident? You’re late, doctor. In this building, ten minutes can be a life.' : 'Mrehba, doctor! You’re the new resident? On time, too. That’s already better than the last one.' },
      { who: 'khadija', text: 'I’m Khadija. Twenty-two years on this floor. If you need anything, from gauze to gossip, you come to me.' },
      { who: 'chief', text: 'So you are the one the faculty sent us. Listen carefully, because I will only say this once.' },
      { who: 'chief', text: 'The ministry thinks Sbitar 36 is too old and too expensive. Clinique Atlas wants this land. On Friday an inspector comes to decide if we stay open.' },
      {
        who: 'chief', text: 'Every patient you save this week is a reason to keep these doors open. Can I count on you?',
        choices: [
          { text: 'You can count on me.', fx: { rep: 2, trust: { chief: 1 } }, reply: 'Good. Words are cheap; show me in theatre.' },
          { text: 'Why not just move to the new clinic?', fx: { trust: { chief: -1 } }, reply: 'Because Clinique Atlas charges more than a fisherman earns in a year. Who treats him then? Think about that.' }
        ]
      },
      { who: 'khadija', text: 'Your first patient is waiting: Yassine, cut on a window. Theatre 1 is down the corridor. Wash your hands, and go.' }
    ],
    done: () => [
      { who: 'khadija', text: 'Not bad for a first day. Yassine’s mother brought msemen for the whole floor. Go home, sleep. Tomorrow will be busier.' }
    ]
  },
  2: {
    title: 'Day 2 · Glass and nerves',
    morning: 'Day two. Word is spreading that Sbitar 36 is in trouble.',
    missions: [
      { caseId: 'shard', patient: P('Salma', 31, 'fell through a glass table'), family: 'reda' },
      { caseId: 'arm', patient: P('Kenza', 9, 'fell off her bike onto a broken bottle') }
    ],
    arrive: ({ late }) => [
      { who: 'khadija', text: late ? 'Late again? Dr. Benjelloun noticed. Hurry.' : 'Sbah lkhir, doctor. Busy morning: a glass injury and a little girl who fell off her bike.' },
      { who: 'khadija', text: 'And there’s a young man in the waiting area, Reda. His sister is the glass patient. He’s been pacing for an hour. Talk to him before you operate.' }
    ],
    talks: {
      reda: () => [
        { who: 'reda', text: 'Doctor! Is my sister going to be okay? There was so much blood… Tell me she’ll be fine. Promise me!' },
        {
          who: 'reda', text: 'Please. Just promise.',
          choices: [
            { text: 'I can’t promise, but I’ll tell you honestly how it goes.', fx: { rep: 2, trust: { reda: 2 }, flag: 'honestReda' }, reply: 'Okay… okay. At least you’re honest. Thank you, doctor.' },
            { text: 'Don’t worry, she’ll be absolutely fine.', fx: { trust: { reda: 1 } }, reply: 'Thank you! Thank you! I knew this hospital was good.' }
          ]
        },
        { who: 'you', text: 'Doctors avoid promising outcomes. Honest updates build more trust than reassurance that might turn out false.' }
      ]
    },
    done: ({ flags }) => [
      { who: 'reda', text: flags.honestReda ? 'Doctor, you told me the truth and you saved her. I’m posting about this hospital everywhere.' : 'She’s awake! Thank you, doctor. I’ll tell everyone.', fx: { rep: 2 } },
      { who: 'khadija', text: 'Did you hear? The inspector’s visit is confirmed for Friday. Drive safe tomorrow; you take the Corniche, no?' }
    ]
  },
  3: {
    title: 'Day 3 · On the Corniche',
    morning: 'Day three. Take the coastal road to work.',
    roadside: 'abdellah',
    missions: [{ caseId: 'appx', patient: P('Omar', 17, 'has had sharp pain low on the right side since last night'), family: 'fatima', gate: 'fatima' }],
    arrive: ({ late, flags }) => [
      flags.savedAbdellah
        ? { who: 'khadija', text: 'Doctor! The ambulance brought in an old fisherman. Youssef says a doctor did CPR on the street. That was you? Everyone’s talking about it.' }
        : flags.missedAbdellah
          ? { who: 'khadija', text: 'They brought in an old fisherman who collapsed on the Corniche. Nobody helped him for twenty minutes. He’s in intensive care.' }
          : { who: 'khadija', text: late ? 'You’re late. Something happen on the road?' : 'Good morning, doctor.' },
      { who: 'khadija', text: 'We have a 17-year-old, Omar. Pain low on the right, fever. I think appendicitis. But his mother wants to take him to Clinique Atlas. Go and talk to her.' }
    ],
    talks: {
      fatima: () => [
        { who: 'fatima', text: 'I’m taking my son to Clinique Atlas. Everyone says this hospital is closing. Why would I let him be cut open here?' },
        {
          who: 'fatima', text: 'Tell me why I should stay.',
          choices: [
            { text: 'If his appendix bursts on the way, infection spreads through his belly. He needs surgery now.', fx: { rep: 3, trust: { fatima: 2 }, flag: 'fatimaStays' }, reply: 'Forty minutes in traffic… and it could burst. Allah… Fine. Do it here. Save my son.' },
            { text: 'It’s your choice. The clinic is good too.', fx: { trust: { fatima: -1 }, flag: 'fatimaHesitates' }, reply: 'Then… I don’t know. Khadija says you’re good. Fine, but if anything happens…' }
          ]
        },
        { who: 'you', text: 'Respect the family’s choice, but give them the facts they need to make it. A delay with appendicitis can be dangerous.' }
      ]
    },
    done: ({ flags }) => [
      { who: 'fatima', text: 'He’s asking for food already. Doctor… forgive me for doubting this place.', fx: { rep: 2 } },
      { who: 'chief', text: flags.savedAbdellah ? 'CPR on the Corniche and an appendix before lunch. Perhaps the faculty sent us someone useful after all.' : 'Good work today. Two more days until the inspection.' }
    ]
  },
  4: {
    title: 'Day 4 · Blackout',
    morning: 'Day four. A storm hit the coast last night. Half the city has no power.',
    dark: true,
    missions: [
      { caseId: 'shard', patient: P('Brahim', 45, 'was hit by flying glass when the storm broke his shop window'), comp: { bleed: 1.15, label: 'Generator power only: theatre lights are dim' } },
      { caseId: 'arm', patient: P('Hiba', 28, 'slipped on a wet street onto broken glass') }
    ],
    arrive: ({ flags }) => [
      { who: 'khadija', text: 'Doctor, the main power is down. We’re on the generator. Theatre lights are dim, so be careful with every cut.' },
      { who: 'chief', text: 'This is exactly what the ministry will use against us. Old wiring, old building. Show them we work anyway.' },
      ...(flags.savedAbdellah ? [{ who: 'khadija', text: 'Oh, and someone is waiting for you by the window. The fisherman from the Corniche.' }] : [])
    ],
    talks: {
      abdellah: ({ flags }) => flags.savedAbdellah ? [
        { who: 'abdellah', text: 'So you are the doctor who pushed on my chest by the bus stop! My ribs still hurt, wlidi, but my heart is beating. Allah yjazik bikhir.' },
        { who: 'abdellah', text: 'I brought you sardines from this morning’s boat. And… my son works at the ministry. I told him what happened. He listens to his father, sometimes.' },
        { who: 'you', text: 'Bruised or even cracked ribs are common after good CPR. Pushing hard enough matters more than being gentle.' }
      ] : []
    },
    done: () => [
      { who: 'khadija', text: 'Two operations on generator light. When I tell the other nurses, they won’t believe it. Tomorrow is the big day. Sleep, doctor.' }
    ]
  },
  5: {
    title: 'Day 5 · The inspection',
    morning: 'Friday. The inspector is coming to Sbitar 36 today. Everything depends on this shift.',
    missions: [
      { caseId: 'appx', patient: P('Zakaria', 22, 'has a fever and pain that moved to the lower right belly'), comp: { bleed: 1, label: 'The inspector is watching from the gallery' } },
      { caseId: 'arm', patient: P('Rim', 35, 'cut her hand on a broken jar at the market') }
    ],
    arrive: ({ late }) => [
      { who: 'khadija', text: late ? 'Today of all days you’re late?! He’s already here!' : 'He’s here. Navy suit, tablet, doesn’t smile. Breathe, doctor.' },
      { who: 'inspector', text: 'Good morning. I am Amine Lahlou, from the ministry. Don’t mind me. I will watch your work today, then write my report.' },
      { who: 'inspector', text: 'Your chief says this hospital saves people who cannot afford the private clinics. Show me.' }
    ],
    done: ({ rep, flags }) => {
      const good = rep >= 65;
      return [
        { who: 'inspector', text: good ? 'I have seen enough. Your survival numbers, your patients, this team… My report will recommend that Sbitar 36 stays open, with funding for new wiring.' : 'Your team is dedicated, but the numbers are not strong enough. I will recommend a six-month review. Prove me wrong.' },
        ...(flags.savedAbdellah ? [{ who: 'inspector', text: 'And one more thing, doctor. My father is a fisherman. He collapsed on the Corniche on Wednesday. Thank you.' }] : []),
        { who: 'chief', text: good ? 'Sbitar 36 stays. Well done, doctor. You are not a resident any more; you are one of us.' : 'Six months. We have fought for less. Tomorrow we keep working.' },
        { who: 'khadija', text: 'Msemen for everyone tonight! And doctor… tomorrow, same time. The patients don’t stop coming.' }
      ];
    }
  }
};

/** Roadside emergency script (CPR). */
export const ROADSIDE = {
  abdellah: {
    victim: 'abdellah',
    intro: [
      { who: 'bystander', text: 'Help! Is anyone a doctor? The old man just fell. He’s not answering!' }
    ],
    after: ok => ok ? [
      { who: 'paramedic', text: 'Ambulance 36! We’ve got him from here. Good compressions, doctor: he has a pulse. We’re taking him to Sbitar 36.' },
      { who: 'paramedic', text: 'Without you he wouldn’t have made it to the ambulance. Bslama, see you at the hospital.' }
    ] : [
      { who: 'paramedic', text: 'We’ll take over. No pulse yet, but you kept blood moving to his brain. That gives him a chance. Go, doctor, they need you at the hospital.' }
    ]
  },
  random: {
    victim: null,
    intro: [{ who: 'bystander', text: 'Over here! A man collapsed and he’s not breathing properly!' }],
    after: ok => [{ who: 'paramedic', text: ok ? 'Pulse is back! Great work, doctor. We’ll take him in.' : 'We’ll take over from here. You gave him a chance, doctor.' }]
  }
};

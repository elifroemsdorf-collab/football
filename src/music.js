// The menu playlist: 10 original 8-bit songs, written as data. sound.js plays them (Web Audio, no files).
//
// Each song:
//   bpm, swing (0..0.5, pushes the off-beat 8ths late), len (about how many seconds before the next song)
//   lead: 'p25' | 'p12' | 'square' | 'triangle' | 'sine' | 'bell'   (+ chorus: a quiet detuned copy)
//   echo: 0..0.5 (dotted-8th echo on the lead), pad: soft held chords, arp: 16-step chord arpeggio
//   bass: 16 steps per bar, r=root 3=third 5=fifth 7=seventh 6=sixth o=octave, '-' hold, '.' rest
//   drums: { k: kick, s: snare, h: hat } 16 steps per bar, x = hit, o = soft hit
//   sections: { A: { chords: [one per bar], lead: '8 notes per bar' }, B: ... }, order: which sections loop
//   lead notes: c5 = middle-C octave up (MIDI 72), '.' rest, '-' hold the note before, '|' is just a bar line
export const SONGS = [
  {
    id: 'kickoff', name: 'KICKOFF ANTHEM', bpm: 132, lead: 'square', chorus: true, vol: 0.07,
    bass: 'r-o-5-o-r-o-5-o-', drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    sections: {
      A: {
        chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'],
        lead: `c5 e5 g5 e5 c6 . g5 e5 | a5 . g5 e5 c5 e5 a5 . | f5 a5 c6 a5 g5 f5 e5 d5 | g5 . d5 g5 b5 . g5 . |
               c6 b5 c6 g5 e5 g5 c6 . | a5 g5 e5 c5 a4 c5 e5 . | f5 . a5 . c6 d6 c6 a5 | g5 b5 d6 b5 g5 . . .`,
      },
      B: {
        chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'],
        lead: `a5 - - - c6 - a5 - | b5 - - - d6 - b5 - | g5 - b5 - e6 - d6 - | c6 - - - a5 - - - |
               f5 . a5 . c6 . f6 . | d6 - - - b5 - g5 - | e6 - d6 - c6 - g5 - | c6 - - - - - . . `,
      },
    },
    order: ['A', 'A', 'B'],
  },
  {
    id: 'drill', name: 'TWO-MINUTE DRILL', bpm: 160, lead: 'p25', vol: 0.07,
    bass: 'r.r.r.r.r.r.o.r.', drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    sections: {
      A: {
        chords: ['Em', 'C', 'D', 'Em', 'Em', 'C', 'D', 'Em'],
        lead: `b4 . b4 e5 g5 . f#5 e5 | e5 - - - c5 d5 e5 . | d5 . d5 f#5 a5 . g5 f#5 | e5 - - - . . b4 . |
               b4 . b4 e5 g5 . a5 b5 | c6 - b5 a5 g5 . e5 . | f#5 . g5 a5 b5 . a5 f#5 | e5 - - - - . . . `,
      },
      B: {
        chords: ['Am', 'Am', 'C', 'C', 'D', 'D', 'B7', 'B7'],
        lead: `a4 c5 e5 a5 . a5 g5 e5 | a5 - g5 - e5 - c5 - | g4 c5 e5 g5 . g5 f#5 e5 | g5 - e5 - c5 - . . |
               f#4 a4 d5 f#5 . f#5 e5 d5 | a5 - - - f#5 - d5 - | d#5 . f#5 . b5 . a5 . | f#5 - d#5 - b4 - . . `,
      },
    },
    order: ['A', 'A', 'B'],
  },
  {
    id: 'chill', name: 'SIDELINE CHILL', bpm: 84, swing: 0.3, lead: 'sine', vol: 0.09, echo: 0.35, pad: true,
    bass: 'r-----r-5-----3-', drums: { k: 'x......x..x.....', s: '....x.......x...', h: 'o.o.o.o.o.o.o.o.' },
    sections: {
      A: {
        chords: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7', 'Fmaj7', 'Em7', 'Dm7', 'Cmaj7'],
        lead: `a5 - g5 e5 - - c5 . | g5 - - - . e5 d5 . | f5 - e5 c5 - a4 - . | e5 - - - - - . . |
               a5 - c6 a5 g5 - e5 . | g5 - b5 g5 e5 - d5 . | c5 d5 f5 a5 - g5 f5 . | e5 - d5 - c5 - - - `,
      },
      B: {
        chords: ['Bbmaj7', 'Am7', 'Gm7', 'C7', 'Bbmaj7', 'Am7', 'Gm7', 'C7'],
        lead: `d5 - f5 a5 - - bb5 a5 | g5 - e5 - c5 - . . | bb4 d5 f5 - - g5 f5 d5 | e5 - - - g5 - bb5 - |
               d6 - - a5 f5 - d5 . | c6 - - g5 e5 - c5 . | bb5 a5 g5 f5 d5 - f5 . | e5 - - - - - . . `,
      },
    },
    order: ['A', 'B'],
  },
  {
    id: 'funk', name: 'ENDZONE FUNK', bpm: 108, lead: 'p25', vol: 0.07,
    bass: 'r..r..o.r.5.o.r.', drums: { k: 'x..x..x...x.....', s: '....x.......x..o', h: 'oooooooooooooooo' },
    sections: {
      A: {
        chords: ['Dm7', 'G7', 'Dm7', 'G7', 'Dm7', 'G7', 'Dm7', 'G7'],
        lead: `d5 . f5 . g5 . a5 c6 | . a5 . g5 f5 . d5 . | . . d5 d5 f5 . g5 . | b5 - a5 g5 f5 . . . |
               d5 . f5 . g5 . a5 c6 | . d6 . c6 a5 . g5 . | f5 . d5 . c5 . d5 f5 | d5 - - - . . . . `,
      },
      B: {
        chords: ['Gm7', 'Gm7', 'A7', 'A7', 'Dm7', 'Dm7', 'Bb7', 'A7'],
        lead: `g5 . bb5 . d6 . c6 bb5 | a5 - g5 . f5 . d5 . | e5 . g5 . a5 . c#6 . | e6 - - - c#6 - a5 . |
               d6 . c6 . a5 . f5 . | g5 . a5 . c6 - a5 . | ab5 . f5 . d5 . bb4 . | a4 . c#5 . e5 . g5 . `,
      },
    },
    order: ['A', 'A', 'B'],
  },
  {
    id: 'epic', name: 'FOURTH QUARTER', bpm: 100, lead: 'square', chorus: true, vol: 0.065, pad: true,
    arp: '0121012101210121',
    bass: 'r-------r---5---', drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x...x...x...x...' },
    sections: {
      A: {
        chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'],
        lead: `e5 - - - a5 - - - | c6 - - - a5 - f5 - | g5 - - - e5 - c5 - | d5 - - - b4 - - - |
               e5 - a5 - c6 - e6 - | f6 - - - e6 - c6 - | e6 - d6 - c6 - g5 - | b5 - - - - - - - `,
      },
      B: {
        chords: ['F', 'G', 'Am', 'Am', 'F', 'G', 'E', 'E'],
        lead: `a5 - c6 - f6 - - - | g5 - b5 - d6 - - - | e6 - - - c6 - - - | a5 - - - - - - - |
               f5 - a5 - c6 - a5 - | d6 - - - b5 - g5 - | g#5 - - - b5 - - - | e6 - - - - - - - `,
      },
    },
    order: ['A', 'B'],
  },
  {
    id: 'arcade', name: 'ARCADE BLITZ', bpm: 150, lead: 'p25', vol: 0.06, arp: '0120120120120120',
    bass: 'r.o.r.o.r.o.r.o.', drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
    sections: {
      A: {
        chords: ['Cm', 'Ab', 'Bb', 'Cm', 'Cm', 'Ab', 'Bb', 'Cm'],
        lead: `c5 eb5 g5 c6 bb5 g5 eb5 g5 | ab5 . ab5 c6 eb6 . c6 ab5 | bb5 . bb5 d6 f6 . d6 bb5 | c6 - g5 - c6 - . . |
               eb6 d6 c6 bb5 g5 bb5 c6 . | c6 bb5 ab5 g5 eb5 g5 ab5 . | bb5 c6 d6 bb5 f5 bb5 d6 f6 | g6 - - - eb6 - c6 - `,
      },
      B: {
        chords: ['Fm', 'Fm', 'Gm', 'Gm', 'Ab', 'Bb', 'G', 'G'],
        lead: `f5 ab5 c6 f6 . c6 ab5 f5 | g5 ab5 c6 . f5 . c5 . | g5 bb5 d6 g6 . d6 bb5 g5 | f5 g5 bb5 . d5 . g4 . |
               ab5 . c6 . eb6 . ab6 . | bb5 . d6 . f6 . bb6 . | b5 - - - d6 - - - | g6 - f6 - d6 - b5 - `,
      },
    },
    order: ['A', 'A', 'B'],
  },
  {
    id: 'snow', name: 'SNOW BOWL', bpm: 96, lead: 'bell', vol: 0.08, echo: 0.3, pad: true,
    bass: 'r-------5-------', drums: { k: 'x.......x.......', s: '............x...', h: 'oooooooooooooooo' },
    sections: {
      A: {
        chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'],
        lead: `d5 - g5 - b5 - a5 g5 | e5 - - - g5 - b5 - | c6 - b5 - a5 - g5 e5 | f#5 - - - d5 - - - |
               d5 - g5 - b5 - d6 - | e6 - d6 - b5 - g5 - | e5 - g5 - c6 - e6 - | d6 - - - - - . . `,
      },
      B: {
        chords: ['C', 'D', 'Bm', 'Em', 'C', 'D', 'G', 'G'],
        lead: `e6 - d6 c6 - - g5 - | f#5 - a5 - d6 - c6 - | b5 - - - f#5 - d5 - | e5 - g5 - b5 - - - |
               c6 - - - e6 - - - | d6 - c6 - a5 - f#5 - | g5 - - - b5 - d6 - | g6 - - - - - - - `,
      },
    },
    order: ['A', 'B'],
  },
  {
    id: 'victory', name: 'VICTORY LAP', bpm: 124, lead: 'p25', chorus: true, vol: 0.07,
    bass: 'r-o-r-o-r-o-5-o-', drums: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    sections: {
      A: {
        chords: ['D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'G'],
        lead: `f#5 . f#5 a5 . f#5 e5 d5 | e5 - - - c#5 . e5 . | d5 . d5 f#5 . d5 b4 . | b4 - d5 - g5 - - - |
               a5 . a5 d6 . a5 f#5 a5 | e5 - - - . e5 f#5 g5 | f#5 . e5 . d5 . b4 . | d5 - - - - . . . `,
      },
      B: {
        chords: ['G', 'A', 'F#m', 'Bm', 'G', 'A', 'D', 'D'],
        lead: `b5 - a5 - g5 - d5 - | e5 . e5 . c#6 - a5 - | f#5 - a5 - c#6 - a5 - | b5 - - - f#5 - d5 - |
               g5 - b5 - d6 - b5 - | e6 - - - c#6 - a5 - | d6 - - - a5 - f#5 - | d6 - - - - - . . `,
      },
    },
    order: ['A', 'A', 'B'],
  },
  {
    id: 'night', name: 'NIGHT GAME', bpm: 112, lead: 'p12', vol: 0.07, echo: 0.4, pad: true, arp: '0123012301230123',
    bass: 'r.r.o.r.r.r.o.r.', drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
    sections: {
      A: {
        chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'],
        lead: `a5 - - - - - e5 - | f5 - - - c6 - - - | g5 - - - e5 - c5 - | d5 - - - b4 - - - |
               a5 - - - c6 - e6 - | f6 - - - e6 - c6 - | e6 - - - d6 - c6 - | b5 - - - - - - - `,
      },
      B: {
        chords: ['Dm', 'Dm', 'Am', 'Am', 'F', 'F', 'G', 'E'],
        lead: `d6 - - - f6 - - - | e6 - d6 - a5 - - - | c6 - - - e6 - - - | a5 - - - - - - - |
               c6 - a5 - f5 - a5 - | c6 - - - a5 - - - | b5 - d6 - g6 - - - | g#5 - - - b5 - e6 - `,
      },
    },
    order: ['A', 'B'],
  },
  {
    id: 'tailgate', name: 'TAILGATE SHUFFLE', bpm: 120, swing: 0.4, lead: 'p25', vol: 0.07,
    bass: 'r-3-5-6-o-6-5-3-', drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x...x.x.x...x.x.' },
    sections: {
      A: {
        chords: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
        lead: `e5 . g5 a5 . c6 a5 . | g5 a5 . e5 - - . . | e5 . g5 a5 . c6 a5 . | e6 - c6 - a5 - . . |
               d5 . f5 f#5 a5 . c6 . | a5 - f#5 - d5 - . . | e5 . g5 a5 . c6 a5 g5 | a5 - - - . . . . |
               b5 . b5 . g#5 - e5 . | a5 . a5 . f#5 - d5 . | c#5 e5 g5 a5 - - c6 a5 | b5 - - - g#5 - e5 - `,
      },
      B: {
        chords: ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7'],
        lead: `a5 . a5 . a5 g5 e5 . | g5 - - e5 g5 - a5 . | c6 . c6 . c6 a5 g5 . | a5 - - - - - . . |
               d6 . d6 . c6 a5 f#5 . | a5 - - - f#5 - d5 . | e5 - g5 - a5 - c6 - | a5 - - - . . e5 g5 |
               b5 - - - g#5 - e5 - | a5 - - - f#5 - d5 - | a5 . g5 . e5 . c#5 . | e5 - g#5 - b5 - . . `,
      },
    },
    order: ['A', 'B'],
  },
];

export type SearchCategoryUnderTest = 'artist' | 'album' | 'track';

export type SearchQualityCase = {
  group:
    | 'typo'
    | 'no diacritics'
    | 'added diacritics'
    | 'decomposed unicode'
    | 'letter case'
    | 'similar names'
    | 'partial';
  category: SearchCategoryUnderTest;
  query: string;
  expected: string;
};

/** Names seeded into one private library. Several of them are deliberately close to each other. */
export const corpus: Record<SearchCategoryUnderTest, string[]> = {
  artist: [
    'Metallica',
    'Radiohead',
    'Kult',
    'Kultura',
    'Kult Cargo',
    'Lady Pank',
    'Lady Gaga',
    'Łąki Łan',
    'Męskie Granie',
    'Dżem',
    'The Beatles',
    'Beatles Tribute Band',
    'Myslovitz',
    'Hey',
    'Björk',
    'Beyoncé',
    'Mötley Crüe',
  ],
  album: [
    'Nevermind',
    'Świt',
    'Świtezianka',
    'Lato',
    'Lato 2000',
    'Babie lato',
    'Źródło',
    'Zażółć gęślą jaźń',
    'OK Computer',
    'OK Computer OKNOTOK 1997 2017',
  ],
  track: [
    'Bohemian Rhapsody',
    'Żółty jesienny liść',
    'Łódź',
    'Lodz Kaliska',
    'Sen',
    'Sen o Warszawie',
    'Sen o dolinie',
    'Jesienny sen',
    'Dziwny jest ten świat (wersja koncertowa z Opola)',
    '100% Bawełna',
    '100 lat',
    'Whisky',
    'Whiskey in the Jar',
    'Sad',
    'Sąd',
    // macOS file names, and so titles read from them, can arrive with decomposed characters.
    'Gęś'.normalize('NFD'),
  ],
};

export const searchQualityCases: SearchQualityCase[] = [
  { group: 'typo', category: 'artist', query: 'Metalica', expected: 'Metallica' },
  { group: 'typo', category: 'artist', query: 'Metallcia', expected: 'Metallica' },
  { group: 'typo', category: 'artist', query: 'Radiohed', expected: 'Radiohead' },
  { group: 'typo', category: 'artist', query: 'Raidohead', expected: 'Radiohead' },
  { group: 'typo', category: 'artist', query: 'Myslowitz', expected: 'Myslovitz' },
  { group: 'typo', category: 'artist', query: 'Klut', expected: 'Kult' },
  { group: 'typo', category: 'album', query: 'Nevermid', expected: 'Nevermind' },
  { group: 'typo', category: 'track', query: 'Bohemian Rapsody', expected: 'Bohemian Rhapsody' },
  { group: 'typo', category: 'track', query: 'Bohemain Rhapsody', expected: 'Bohemian Rhapsody' },

  { group: 'no diacritics', category: 'artist', query: 'laki lan', expected: 'Łąki Łan' },
  { group: 'no diacritics', category: 'artist', query: 'meskie granie', expected: 'Męskie Granie' },
  { group: 'no diacritics', category: 'artist', query: 'dzem', expected: 'Dżem' },
  { group: 'no diacritics', category: 'album', query: 'swit', expected: 'Świt' },
  { group: 'no diacritics', category: 'album', query: 'zrodlo', expected: 'Źródło' },
  {
    group: 'no diacritics',
    category: 'album',
    query: 'zazolc gesla jazn',
    expected: 'Zażółć gęślą jaźń',
  },
  { group: 'no diacritics', category: 'track', query: 'lodz', expected: 'Łódź' },
  {
    group: 'no diacritics',
    category: 'track',
    query: 'zolty jesienny lisc',
    expected: 'Żółty jesienny liść',
  },

  { group: 'no diacritics', category: 'artist', query: 'Bjork', expected: 'Björk' },
  { group: 'no diacritics', category: 'artist', query: 'Beyonce', expected: 'Beyoncé' },
  { group: 'no diacritics', category: 'artist', query: 'motley crue', expected: 'Mötley Crüe' },

  { group: 'added diacritics', category: 'track', query: 'Łódź Kaliska', expected: 'Lodz Kaliska' },

  {
    group: 'decomposed unicode',
    category: 'track',
    query: 'gęś',
    expected: 'Gęś'.normalize('NFD'),
  },

  { group: 'letter case', category: 'artist', query: 'ŁĄKI ŁAN', expected: 'Łąki Łan' },
  { group: 'letter case', category: 'track', query: 'ŻÓŁTY', expected: 'Żółty jesienny liść' },

  { group: 'similar names', category: 'artist', query: 'Kult', expected: 'Kult' },
  { group: 'similar names', category: 'artist', query: 'Kultura', expected: 'Kultura' },
  { group: 'similar names', category: 'artist', query: 'Lady Pank', expected: 'Lady Pank' },
  { group: 'similar names', category: 'artist', query: 'Beatles', expected: 'The Beatles' },
  { group: 'similar names', category: 'album', query: 'Lato', expected: 'Lato' },
  { group: 'similar names', category: 'album', query: 'Świt', expected: 'Świt' },
  { group: 'similar names', category: 'album', query: 'OK Computer', expected: 'OK Computer' },
  { group: 'similar names', category: 'track', query: 'Sen', expected: 'Sen' },
  {
    group: 'similar names',
    category: 'track',
    query: 'Sen o Warszawie',
    expected: 'Sen o Warszawie',
  },
  { group: 'similar names', category: 'track', query: 'Whisky', expected: 'Whisky' },
  { group: 'similar names', category: 'track', query: 'Sad', expected: 'Sad' },
  { group: 'similar names', category: 'track', query: 'Sąd', expected: 'Sąd' },

  {
    group: 'partial',
    category: 'track',
    query: 'Opola',
    expected: 'Dziwny jest ten świat (wersja koncertowa z Opola)',
  },
  { group: 'partial', category: 'artist', query: 'Hey', expected: 'Hey' },
  { group: 'partial', category: 'track', query: '100%', expected: '100% Bawełna' },
];

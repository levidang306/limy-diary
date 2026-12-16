/** memories screens: timeline, memory book (export), memory film (English is the source of truth). */
export default {
  /** What goes into a keepsake; also the default book / film titles. */
  kinds: {
    ALL: {
      title: 'Our Complete Journey',
      body: 'Your own diary and your shared memories, together.',
    },
    SHARED: {
      title: 'Our Memories',
      body: 'Only the memories you share with each other.',
    },
    PERSONAL: {
      title: 'My Diary',
      body: 'Just your personal diary.',
    },
  },

  /** "What goes in" + "Period" picker shared by the book and film screens. */
  scope: {
    whatGoesIn: 'WHAT GOES IN',
    period: 'PERIOD',
    periods: {
      all: 'All time',
      year: 'A year',
      month: 'A month',
      range: 'Dates',
    },
    noMemories: 'No memories yet.',
    from: 'FROM',
    to: 'TO',
    fromA11y: 'From {date}',
    toA11y: 'To {date}',
    badRange: 'The start date is after the end date.',
  },

  /** Shared by books and films. */
  keepsake: {
    makeItYours: 'MAKE IT YOURS',
    showDuration: 'Show how long you’ve been together',
    opening: 'Opening your memories…',
    empty: 'There are no memories in this period yet. Try another one.',
    daysTogether: { one: '{count} day together', other: '{count} days together' },
    unreadable: {
      one: '{count} entry couldn’t be opened on this device and was left out.',
      other: '{count} entries couldn’t be opened on this device and were left out.',
    },
    skippedPhotos: {
      one: '{count} photo couldn’t be loaded.',
      other: '{count} photos couldn’t be loaded.',
    },
  },

  timeline: {
    subtitle: {
      shared: 'Your story together, day by day',
      personal: 'Your own story, day by day',
      all: 'Your story, day by day',
    },
    zoom: { day: 'Day', month: 'Month', year: 'Year', photos: 'Photos' },
    filter: { all: 'All', mine: 'Mine', ours: 'Ours' },
    loadError: 'Could not load your memories.',
    loadMoreError: 'Could not load more.',
    search: 'Search memories',
    jumpA11y: 'Jump to a date',
    jump: 'Jump to date',
    filmA11y: 'Make a memory film',
    film: 'Memory film',
    searching: 'Searching on this device…',
    searched: '{results} · searched on this device',
    fromDay: 'From {date} back · ',
    backToToday: 'Back to today',
    allYears: 'All years',
    noMatch: 'Nothing matches “{query}”.',
    emptyBefore: {
      title: 'Nothing on or before that day',
      body: 'Try a later date, or go back to today.',
    },
    empty: {
      title: 'Your timeline is waiting',
      body: 'Every entry and photo you keep will gather here as a little polaroid wall.',
      write: 'Write today’s entry',
    },
    loadOlder: 'Load older memories',
    yearsA11y: 'Years with memories',
    pickHint: 'Pick a day to read from there back in time.',
  },

  film: {
    title: 'Memory film',
    titleReady: 'Memory film 🎬',
    subtitle: 'A little movie of your story',
    subtitleHere: 'A little movie of your story, made on this device',
    paused: 'Memory films are paused for a little while. Please try again later.',
    webOnly:
      'Memory films are made in the Limy web app for now — your phone will get them soon. Open Limy in a browser on your computer to make one.',
    webOnlyError: 'Memory films are only available on the web for now.',
    privacy:
      'Your film is made right here in this browser from your encrypted diary: the music, every frame and the video file. Nothing is uploaded.',
    privacyPaired: 'Only memories you can open are used, so your partner’s private diary never is.',
    invite: 'Invite your partner to make films of your shared memories too.',
    unsupported: 'This browser can’t make videos. Try a recent Chrome, Edge or Safari.',
    failed: 'Something went wrong while making your film. Please try again.',
    style: 'STYLE',
    shape: 'SHAPE',
    length: 'LENGTH',
    shapes: { vertical: 'Stories 9:16', square: 'Square', landscape: 'Wide 16:9' },
    lengths: { short: '~30 sec', medium: '~1 min', long: '~2 min' },
    picks: 'Picks the most photo-worthy moments from {memories}, spread across the whole period.',
    picksAny: 'Picks moments spread across the whole period.',
    titleField: 'Title',
    music: 'Music',
    musicHint: 'Soft piano, composed on your device for this film',
    stage: {
      music: 'Composing your music…',
      finishing: 'Wrapping it up…',
      frames: 'Filming… {percent}%',
    },
    keepOpen: 'Keep this tab open while your film is being made.',
    ready: 'Your film is ready 💞',
    playerLabel: 'Your memory film',
    details: '{duration} · made from {memories} · {format}',
    noMusic: 'no music (this browser can’t encode audio)',
    download: 'Download',
    notEncrypted: 'The video isn’t encrypted — keep it somewhere private.',
    makeAnother: 'Make another film',
    make: 'Make our film 🎬',
    styles: {
      film: {
        name: 'Warm film',
        a11y: 'Warm film style',
        body: 'Full-screen photos, slow camera moves',
      },
      polaroid: {
        name: 'Polaroid',
        a11y: 'Polaroid style',
        body: 'Framed photos on a soft backdrop',
      },
    },
    /** Drawn into the video itself. */
    labels: {
      toBeContinued: 'To be continued…',
      madeWith: 'Made with Limy',
    },
  },

  book: {
    title: 'Export our journey',
    subtitle: 'A memory book, made on your device',
    privacy:
      'Your book is made right here on this device from your encrypted diary — it never passes through Limy’s servers.',
    privacyPaired:
      'Only entries you can open are included, so your partner’s private diary never is.',
    invite: 'Invite your partner to make books of your shared memories too.',
    failed: 'Something went wrong while making your book. Please try again.',
    template: 'TEMPLATE',
    coverTitle: 'Cover title',
    dedication: 'A message on the first page (optional)',
    dedicationPlaceholder: 'For you — for every rainy Sunday…',
    includePhotos: 'Include photos',
    stage: {
      saving: 'Putting the pages together…',
      layout: 'Laying out {done} of {total} memories',
      layoutPhotos: ' · {done} of {total} photos',
    },
    ready: 'Your book is ready 📚',
    downloadAgain: 'Download again',
    shareOrSave: 'Share or save',
    notEncrypted: 'The PDF isn’t encrypted — keep it somewhere private.',
    makeAnother: 'Make another book',
    make: 'Make my book',
    orFilm: 'Or make a memory film 🎬',
    templates: {
      polaroid: {
        name: 'Polaroid',
        a11y: 'Polaroid template',
        body: 'Warm pages, framed photos',
      },
      classic: {
        name: 'Classic',
        a11y: 'Classic template',
        body: 'Clean white pages',
      },
    },
    /** Printed in the PDF itself. */
    labels: {
      forYou: 'For you,',
      theEnd: 'To be continued…',
      closing:
        'Made on your own device from your end-to-end encrypted diary. Nobody else — not even Limy — could read these pages.',
      madeWith: 'Made with Limy',
      by: 'by',
      coverFooter: 'A LIMY MEMORY BOOK',
      feeling: {
        great: 'Feeling great',
        good: 'Feeling good',
        okay: 'Feeling okay',
        low: 'Feeling low',
        bad: 'Feeling rough',
      },
    },
  },
};

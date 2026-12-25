export const occasions = [
  {
    slug: 'birthday',
    name: 'Birthdays',
    colour: '#ffedbe',
    title: 'A birthday surprise from miles away',
    intro:
      'Tell them you’re flying home or reveal the present you’ve been keeping quiet about. You can still see their face when they find out.',
    tip: 'Add a photo of the two of you from a past birthday. Save the news for the final line.',
    ideas: [
      'Happy birthday! Save me a slice of cake. I’m flying home on Friday!',
      'I know you said no presents. How about a whole Saturday together instead? I’ve booked our favourite place for lunch.',
      'Remember that song we used to play on repeat? We’re going to hear it live. Happy birthday!',
    ],
  },
  {
    slug: 'long-distance',
    name: 'Long distance',
    colour: '#e3dcff',
    title: 'Bring the next visit a little closer',
    intro:
      'Different time zones make it hard to get the timing right. Leave a surprise they can open when they’re ready, then watch their reaction later.',
    tip: 'Record a short video at a place you both recognise. Ask them to open the link somewhere they’re comfortable being on camera.',
    ideas: [
      'You know how we’ve been counting down the weeks? Start counting in hours. I land tomorrow!',
      'Two sofas, one film. I’ve sent dinner to yours. Meet me on a call at eight?',
      'That café where we first met has a table booked for two on Sunday. See you there.',
    ],
  },
  {
    slug: 'valentines-day',
    name: 'Valentine’s Day',
    colour: '#ffdce6',
    title: 'A Valentine they can open anywhere',
    intro:
      'Recreate your first date, reveal a weekend away or say the thing you’ve been saving for 14 February.',
    tip: 'Add a photo from your first date or a short video clue. Send a one-time link just to your Valentine.',
    ideas: [
      'Same little restaurant. Same table by the window. Seven o’clock on Valentine’s Day. Can I take you on our first date again?',
      'Clear your weekend. Pack something warm. I’ve booked us a cabin by the sea!',
      'I still think about the way you made me laugh on the train home. I’d miss my stop all over again for you.',
    ],
  },
  {
    slug: 'gift-reveal',
    name: 'Gift reveals',
    colour: '#cbf2e8',
    title: 'Give them the good news first',
    intro:
      'Turn concert tickets, a trip or an experience into a surprise you can watch them unwrap from anywhere.',
    tip: 'Use a photo of the destination or a close-up clue. Keep booking references, ticket codes and addresses out of the picture.',
    ideas: [
      'You can take those tickets off your wish list. We’re going! Just the two of us, front row.',
      'Remember that little street in Lisbon we saved? I’ve booked us three nights just around the corner.',
      'You’ve watched enough people making pasta. On Saturday we’re learning to make it together!',
    ],
  },
  {
    slug: 'mothers-day',
    name: 'Mother’s Day',
    colour: '#f4e0fa',
    title: 'Tell Mum what stayed with you',
    intro:
      'Bring back a small memory she might have forgotten, or tell her about a day you’ve planned just for her.',
    tip: 'Choose an old family photo and add the detail that makes you smile every time you see it.',
    ideas: [
      'Mum, you taught me to bake and always let me lick the spoon. This Sunday I’m making tea and bringing the cake!',
      'Those flowers you love are in bloom. I’ve booked us a day at the gardens, just you and me.',
      'I still sing along to every song you played in the car. Guess who we’re going to see together next month?',
    ],
  },
  {
    slug: 'fathers-day',
    name: 'Father’s Day',
    colour: '#d8ebff',
    title: 'Give Dad a day to look forward to',
    intro:
      'Send a favourite memory and a plan to make a new one. Catch his first reaction, even if you’re in different cities.',
    tip: 'Make a short video holding a clue to your plans. Keep the answer for your written message.',
    ideas: [
      'Dad, remember my first match? This time the tickets are on me. Keep next Saturday free!',
      'I’ve found the map from our first walk together. Fancy doing it again on Sunday? I’ll bring the sandwiches.',
      'You always said we’d fix that old bike together one day. I’m coming round with the tools this weekend!',
    ],
  },
] as const;

export type Occasion = (typeof occasions)[number];

export function occasionIdea(key: string | null) {
  if (!key) return;
  const slug = key.slice(0, key.lastIndexOf('-'));
  return occasions
    .find(item => item.slug === slug)
    ?.ideas.find((_, index) => key === slug + '-' + (index + 1));
}

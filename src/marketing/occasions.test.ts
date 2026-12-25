import { occasionIdea, occasions } from './occasions';
import pages from './metadata.json';
import { signInDestination } from '../utils/signInDestination';

it('keeps the public occasion links and preview pages in sync', () => {
  const paths = occasions.map(item => '/occasions/' + item.slug);
  expect(paths.sort()).toEqual(
    Object.keys(pages)
      .filter(key => key.startsWith('/occasions/'))
      .sort()
  );
});

it.each(occasions)('returns every $slug idea to the editor after login', item => {
  item.ideas.forEach((message, index) => {
    const key = item.slug + '-' + (index + 1);
    const path = '/create?idea=' + key;
    expect(occasionIdea(key)).toEqual(message);
    expect(message.length).toBeLessThanOrEqual(500);
    expect(signInDestination(path)).toBe(path);
  });
});

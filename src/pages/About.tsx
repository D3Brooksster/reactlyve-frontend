import { Gift, Link2, Video, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';

const topics = [
  {
    title: 'What can I send?',
    Icon: Gift,
    body: 'Write a note, add a photo or attach a video. Share the news that you’re moving closer, invite someone on a trip, or surprise them with a birthday greeting.',
  },
  {
    title: 'Who can open the message?',
    Icon: Link2,
    body: 'A reusable link lets several people react. Choose One-time only to send a separate link to each person. Each link expires when someone starts a reaction. You can protect either type with a passcode and send it separately.',
  },
  {
    title: 'How does recording work?',
    Icon: Video,
    body: 'Your recipient can preview their camera and leave without recording. If they agree, a five-second countdown leads into the surprise. Video and audio recording start as the message appears. Their first take sends automatically. They can replay it while the page is open, but they can’t re-record or delete it.',
  },
];

export default function About() {
  return (
    <MainLayout>
      <div className="page-width grid items-center gap-10 py-14 md:grid-cols-[1fr_1.2fr] md:gap-16 lg:py-20">
        <div className="max-w-lg">
          <h1 className="text-4xl font-extrabold sm:text-5xl">About Reactlyve</h1>
          <p className="mt-5 text-lg leading-relaxed text-neutral-600 dark:text-neutral-300">
            When you can’t be there to see someone open a surprise, Reactlyve lets them send you
            that first smile on video.
          </p>
          <Link to="/create" className="btn btn-primary mt-6 rounded-full px-6 py-3 text-base">
            Create a message <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className="grid grid-cols-2 items-center gap-2 px-2">
          <img
            src="/birthday.webp"
            alt="A birthday greeting with a cake and lit candles"
            width="640"
            height="640"
            className="mt-10 -rotate-6 rounded-3xl border-[6px] border-white shadow-lg"
          />
          <img
            src="/reaction.webp"
            alt="A surprised smile in response"
            width="900"
            height="1125"
            className="rotate-6 rounded-3xl border-[6px] border-white shadow-lg"
          />
        </div>
      </div>
      <div className="bg-white dark:bg-neutral-850">
        <div className="mx-auto max-w-3xl space-y-9 px-5 py-14 sm:px-8">
          {topics.map(({ title, Icon, body }) => (
            <section key={title} className="flex items-start gap-4">
              <Icon
                aria-hidden="true"
                className="mt-1 shrink-0 text-primary-600 dark:text-primary-400"
              />
              <div>
                <h2 className="text-xl font-bold">{title}</h2>
                <p className="mt-2 leading-relaxed text-neutral-600 dark:text-neutral-300">
                  {body}
                </p>
              </div>
            </section>
          ))}
          <p className="border-t border-neutral-200 pt-6 dark:border-neutral-700">
            Read our{' '}
            <Link to="/privacy" className="font-semibold underline">
              Privacy Policy
            </Link>{' '}
            or{' '}
            <a className="font-semibold underline" href="mailto:support@reactlyve.com">
              contact support
            </a>
            .
          </p>
        </div>
      </div>
    </MainLayout>
  );
}

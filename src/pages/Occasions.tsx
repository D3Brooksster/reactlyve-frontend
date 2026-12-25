import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  PenLine,
  ShieldCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import OccasionGrid from '../marketing/OccasionGrid';
import OccasionArt from '../marketing/OccasionArt';
import { occasions, type Occasion } from '../marketing/occasions';
import NotFound from './NotFound';

function CopyPage({ slug }: { slug?: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const url = 'https://reactlyve.com/occasions' + (slug ? '/' + slug : '');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  };
  return (
    <div>
      <button className="btn btn-outline rounded-full" onClick={copy}>
        {status === 'copied' ? (
          <Check size={17} aria-hidden="true" />
        ) : (
          <Link2 size={17} aria-hidden="true" />
        )}
        <span aria-live="polite">
          {status === 'copied' ? 'Page link copied' : 'Copy page link'}
        </span>
      </button>
      {status === 'manual' && (
        <div className="mt-2">
          <label className="block text-sm font-semibold">
            Copy this public page link
            <input
              className="input mt-2"
              readOnly
              value={url}
              onFocus={e => e.currentTarget.select()}
              onClick={e => e.currentTarget.select()}
            />
          </label>
        </div>
      )}
    </div>
  );
}

function IdeaPicker({ item }: { item: Occasion }) {
  const [index, setIndex] = useState(0);
  const count = item.ideas.length;
  return (
    <section aria-label="Message ideas" className="idea-picker">
      <div className="idea-card" style={{ backgroundColor: item.colour }}>
        <OccasionArt slug={item.slug} />
        <div aria-live="polite" aria-atomic="true">
          <p className="text-sm font-bold">
            Message idea {index + 1} of {count}
          </p>
          <blockquote>“{item.ideas[index]}”</blockquote>
        </div>
        <div className="flex items-center justify-between gap-2">
          <button
            className="idea-turn"
            aria-label="Previous idea"
            onClick={() => setIndex((index + count - 1) % count)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <Link className="btn btn-ink px-4" to={'/create?idea=' + item.slug + '-' + (index + 1)}>
            <PenLine size={16} aria-hidden="true" /> Use this idea
          </Link>
          <button
            className="idea-turn"
            aria-label="Next idea"
            onClick={() => setIndex((index + 1) % count)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="mt-4 text-center text-sm text-neutral-600 dark:text-neutral-300">
        You can edit the message before you send it.
      </p>
    </section>
  );
}

function OccasionPage({ item }: { item: Occasion }) {
  return (
    <MainLayout>
      <div className="page-width pb-14 pt-7 sm:pt-10 sm:pb-20">
        <Link
          to="/occasions"
          className="inline-flex items-center gap-2 text-sm font-bold hover:underline"
        >
          <ArrowLeft size={17} aria-hidden="true" /> All occasions
        </Link>
        <div className="mt-8 grid items-center gap-10 md:grid-cols-2 md:gap-12 lg:gap-20">
          <div>
            <p className="mb-4 font-bold text-primary-700 dark:text-primary-300">{item.name}</p>
            <h1 className="marketing-title">{item.title}</h1>
            <p className="marketing-intro">{item.intro}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/create" className="btn btn-primary rounded-full">
                Write your own <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <CopyPage slug={item.slug} />
            </div>
            <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-300">
              Start free.{' '}
              <Link className="font-bold underline underline-offset-2" to="/pricing">
                Compare plans
              </Link>
            </p>
          </div>
          <IdeaPicker item={item} />
        </div>
      </div>
      <section className="bg-white dark:bg-neutral-850">
        <div className="page-width grid gap-8 py-12 md:grid-cols-2 md:gap-12 lg:gap-20">
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
              <PenLine size={21} aria-hidden="true" /> Make it personal
            </h2>
            <p className="leading-relaxed text-neutral-600 dark:text-neutral-300">{item.tip}</p>
          </div>
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
              <ShieldCheck size={22} aria-hidden="true" /> Before they open it
            </h2>
            <p className="leading-relaxed text-neutral-600 dark:text-neutral-300">
              Share your surprise link privately. They don’t need an account. They can leave or
              agree to record video and audio to see your surprise. Their first take sends to you
              automatically, with no retakes.{' '}
              <Link to="/#faq" className="font-bold underline underline-offset-2">
                Learn more
              </Link>
            </p>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}

export default function Occasions() {
  const { slug } = useParams();
  if (slug) {
    const item = occasions.find(entry => entry.slug === slug);
    return item ? <OccasionPage key={item.slug} item={item} /> : <NotFound />;
  }

  return (
    <MainLayout>
      <div className="page-width py-12 sm:py-16">
        <header className="mb-10 text-center">
          <h1 className="marketing-title">
            Surprises for{' '}
            <span className="text-primary-600 dark:text-primary-400">every occasion</span>
          </h1>
          <p className="marketing-intro mx-auto max-w-xl">
            Find a message you like and make it yours. Share a link, then watch their first reaction
            when they agree to record.
          </p>
        </header>
        <OccasionGrid />
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link to="/create" className="btn btn-primary rounded-full">
            Create a surprise <ArrowRight aria-hidden="true" size={17} />
          </Link>
          <CopyPage />
        </div>
        <p className="mt-5 text-center text-sm">
          Your first three messages are free.{' '}
          <Link to="/pricing" className="font-bold underline underline-offset-2">
            See plans and limits
          </Link>
        </p>
      </div>
    </MainLayout>
  );
}

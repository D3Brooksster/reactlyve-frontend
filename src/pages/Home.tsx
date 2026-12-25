import { useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  CirclePlay,
  Link2,
  MailOpen,
  Plus,
  Send,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import MainLayout from '../layouts/MainLayout';
import Modal from '../components/common/Modal';
import { OccasionShowcase } from '../marketing/OccasionGrid';
import { plans } from '../marketing/plans';
import './Home.css';

const steps = [
  {
    title: 'Create a surprise',
    description:
      'Write a personal message and add a photo or video. Choose how long to record their reaction.',
    icon: MailOpen,
    color: 'bg-[#ffe3ea] text-[#cf2550]',
  },
  {
    title: 'Share the link',
    description:
      'Use one reusable link for a group or send each person a one-time link. You can also share a QR code.',
    icon: Link2,
    color: 'bg-[#fff0c8] text-[#9b5800]',
  },
  {
    title: 'Watch their reaction',
    description:
      'Once they agree to record, their first take goes straight to your dashboard when recording ends.',
    icon: Video,
    color: 'bg-[#e9e2ff] text-[#6942c6]',
  },
];

const questions = [
  [
    'Is Reactlyve free?',
    'Yes. New senders can create three messages and receive up to nine reactions, with a maximum of three per message. Recipients never need to pay.',
  ],
  [
    'Does the recipient need an account?',
    'No. They open your link in a browser on a phone or computer with a camera and microphone. Only the sender needs to sign in.',
  ],
  [
    'When does recording start?',
    'Your recipient can preview their camera and leave before recording. If they agree to record and select Start Reaction, a five-second countdown begins. Video and audio recording start when the surprise appears.',
  ],
  [
    'Can recipients review their reaction?',
    'Yes. Their first take sends automatically when recording ends. They can replay it while the page is open, but they can’t re-record or delete it. If the upload fails, they can retry with the same recording.',
  ],
  [
    'Can I limit who opens my message?',
    'A reusable link lets several people react. Choose One-time only to give each person a separate link that expires when they start their reaction. With either option, you can add a passcode and send it separately.',
  ],
  [
    'Can I save the reaction?',
    'Yes. Open the message in your dashboard to watch or download the reaction. Ask the person who recorded it before sharing it with anyone else.',
  ],
];

function BirthdayExample({ createLink, onClose }: { createLink: string; onClose: () => void }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <Modal isOpen onClose={onClose} title="A birthday surprise">
      <div aria-live="polite">
        <img
          className="aspect-[5/4] w-full rounded-xl object-cover object-[50%_35%]"
          src={revealed ? '/reaction.webp' : '/birthday.webp'}
          alt={
            revealed
              ? 'A delighted recipient smiling in surprise'
              : 'A friend holding out a birthday cake'
          }
        />
        <h3 className="mt-5 text-lg font-bold">{revealed ? 'Their reaction' : 'Your message'}</h3>
        <p className="mt-1.5 text-neutral-600 dark:text-neutral-300">
          {revealed
            ? 'With their consent, the first take uploads automatically. You can watch it in your dashboard.'
            : '“Happy birthday, Maya! I’m flying home for the weekend. Save me a slice!”'}
        </p>
      </div>
      <p className="my-5 text-sm text-neutral-500 dark:text-neutral-400">
        Sample photos only. Your camera and microphone stay off.
      </p>
      <div className="flex flex-wrap justify-between gap-2">
        {revealed ? (
          <>
            <button className="btn btn-ghost" onClick={() => setRevealed(false)}>
              <ArrowLeft size={17} />
              Back
            </button>
            <Link to={createLink} className="btn btn-primary">
              Create a message <ArrowRight size={17} />
            </Link>
          </>
        ) : (
          <button className="btn btn-primary w-full" onClick={() => setRevealed(true)}>
            See their reaction <ArrowRight size={17} />
          </button>
        )}
      </div>
    </Modal>
  );
}

function ReactionPhotos() {
  return (
    <div className="photo-pair" aria-hidden="true">
      <div className="portrait portrait-reaction">
        <img src="/reaction.webp" alt="" width="900" height="1125" />
        <div className="rec-label">
          <span /> REC
        </div>
      </div>
      <div className="portrait portrait-message">
        <img src="/birthday.webp" alt="" width="640" height="640" />
        <div className="message-label">
          <MailOpen size="1.3em" strokeWidth={2.3} /> Your message
        </div>
      </div>
      <svg
        className="loop-arrow"
        viewBox="0 0 130 130"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 121C5 84 14 49 45 47C79 45 58 84 42 66C23 44 48 10 111 15M92 3L113 15L94 30" />
      </svg>
      <svg
        className="rays"
        viewBox="0 0 90 82"
        fill="none"
        stroke="#ffb534"
        strokeWidth="8"
        strokeLinecap="round"
      >
        <path d="M10 33 19 5M34 46 67 15M48 68 81 62" />
      </svg>
      <svg className="heart-sticker" viewBox="0 0 116 108" fill="none">
        <path
          d="M56 96C48 91 8 66 8 37C8 11 38 0 56 25C74 -1 108 11 108 37C108 60 76 87 56 96Z"
          fill="#fa4d70"
          stroke="white"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        <path d="M24 37Q25 27 34 26" stroke="#ffb9cb" strokeWidth="6" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();
  const [showExample, setShowExample] = useState(false);
  const createLink = user ? '/create' : '/login?redirect=/create';

  return (
    <MainLayout>
      <section className="home-hero">
        <div className="page-width hero-content">
          <div className="hero-copy">
            <h1>
              Send a surprise.
              <br />
              See their{' '}
              <span className="relative inline-block text-primary-600 dark:text-primary-400">
                reaction.
                <svg
                  aria-hidden="true"
                  className="absolute -bottom-[0.2em] left-0 w-full"
                  viewBox="0 0 280 23"
                >
                  <path d="M4 17Q104 -9 276 11Q279 12 274 15Q150 6 8 22Q0 22 4 17" fill="#ffb833" />
                </svg>
              </span>
              <br />
              Keep the memory.
            </h1>
            <p className="hero-lead">
              Even when you can’t be there. Send a birthday wish, reveal a gift or tell them you’re
              coming home. Watch their first reaction whenever you like.
            </p>
            <div className="hero-actions">
              <Link to={createLink} className="btn btn-primary">
                <Send size={19} aria-hidden="true" />{' '}
                {user ? 'Create a surprise' : 'Start for free'}
              </Link>
              {user ? (
                <Link to="/dashboard" className="btn btn-outline">
                  My dashboard <ArrowRight size={18} />
                </Link>
              ) : (
                <button className="btn btn-outline" onClick={() => setShowExample(true)}>
                  <CirclePlay size={21} aria-hidden="true" /> See an example
                </button>
              )}
            </div>
            <p className="mt-5 flex items-center justify-center gap-2 text-sm font-medium text-neutral-600 md:justify-start dark:text-neutral-300">
              <ShieldCheck size={17} aria-hidden="true" /> They choose whether to record. No account
              needed to react.
            </p>
          </div>
          <ReactionPhotos />
        </div>
      </section>
      <OccasionShowcase />
      <section id="how-it-works" className="py-14 sm:py-16">
        <div className="page-width text-center">
          <h2 className="home-heading">How it works</h2>
          <ol className="mx-auto mt-10 grid max-w-[1080px] gap-9 md:grid-cols-3 md:gap-8">
            {steps.map(({ title, description, icon: Icon, color }, index) => (
              <li className="relative" key={title}>
                <div
                  className={`relative mx-auto grid size-[4.5rem] place-items-center rounded-[1.6rem] ${color}`}
                >
                  <Icon size={33} aria-hidden="true" strokeWidth={1.9} />
                  <span className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-neutral-900 text-xs font-bold text-white ring-[3px] ring-neutral-50 dark:bg-neutral-700 dark:ring-neutral-900">
                    {index + 1}
                  </span>
                </div>
                {index < 2 && (
                  <svg
                    aria-hidden="true"
                    className={`step-arrow ${index === 1 ? '-scale-y-100' : ''}`}
                    viewBox="0 0 200 40"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M3 30Q95 -12 195 27" strokeDasharray="5 8" />
                    <path d="M186 17L196 27L182 31" strokeLinejoin="round" />
                  </svg>
                )}
                <h3 className="mt-5 text-[1.35rem] font-bold">{title}</h3>
                <p className="mx-auto mt-2 max-w-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                  {description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="bg-white py-14 sm:py-16 dark:bg-neutral-850">
        <div className="page-width text-center">
          <h2 className="home-heading">Your first three surprises are free</h2>
          <p className="mt-4 text-neutral-600 dark:text-neutral-300">
            Get up to three reactions per message. Explore our proposed paid plans for bigger
            occasions.
          </p>
          <ul className="mx-auto my-8 grid max-w-4xl grid-cols-2 gap-y-6 sm:grid-cols-4">
            {plans.map(plan => (
              <li
                key={plan.name}
                className="border-neutral-200 px-1 even:border-l sm:not-first:border-l dark:border-neutral-700"
              >
                <h3 className="font-bold">{plan.name}</h3>
                <p className="mt-1 text-2xl font-extrabold tracking-tight">{plan.price}</p>
                <span className="text-sm text-neutral-600 dark:text-neutral-300">
                  {plan.period}
                </span>
              </li>
            ))}
          </ul>
          <Link className="btn btn-ink rounded-full px-6 py-3" to="/pricing">
            Compare plans <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <section id="faq" className="mx-auto max-w-3xl px-5 py-16 sm:py-20">
        <h2 className="home-heading mb-8 text-center">Frequently asked questions</h2>
        {questions.map(([question, answer]) => (
          <details
            key={question}
            className="group border-b border-neutral-200 dark:border-neutral-700"
          >
            <summary className="flex list-none items-center justify-between gap-3 py-5 text-lg font-bold [&::-webkit-details-marker]:hidden">
              {question}{' '}
              <Plus
                aria-hidden="true"
                size={20}
                className="shrink-0 transition-transform group-open:rotate-45"
              />
            </summary>
            <p className="pb-5 leading-relaxed text-neutral-600 dark:text-neutral-300">{answer}</p>
          </details>
        ))}
      </section>
      {showExample && (
        <BirthdayExample createLink={createLink} onClose={() => setShowExample(false)} />
      )}
    </MainLayout>
  );
}

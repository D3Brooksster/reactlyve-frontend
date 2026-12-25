import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import OccasionArt from './OccasionArt';
import { occasions } from './occasions';
import './occasions.css';

export default function OccasionGrid({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? 'occasion-grid compact' : 'occasion-grid'}>
      {occasions.slice(0, compact ? 4 : undefined).map(item => (
        <Link
          key={item.slug}
          className="occasion-link"
          style={{ backgroundColor: item.colour }}
          to={'/occasions/' + item.slug}
        >
          <OccasionArt slug={item.slug} />
          <span>
            {item.name} <ArrowUpRight aria-hidden="true" />
          </span>
        </Link>
      ))}
    </div>
  );
}

export function OccasionShowcase() {
  return (
    <section className="bg-white dark:bg-neutral-850">
      <div className="page-width py-12 sm:py-16">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <h2 className="home-heading">What’s the occasion?</h2>
          <Link
            className="inline-flex items-center gap-2 font-bold text-primary-700 hover:underline dark:text-primary-300"
            to="/occasions"
          >
            All occasions <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </div>
        <OccasionGrid compact />
      </div>
    </section>
  );
}

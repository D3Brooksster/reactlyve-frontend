import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import pages from './metadata.json';

export default function PageMetadata() {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname.replace(/\/+$/, '') || '/';
    const page = pages[path as keyof typeof pages];
    const { title, description } = page ?? pages['/'];
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);

    // Never canonicalise an invitation, account page or unknown URL as a campaign.
    const canonical = document.querySelector('link[rel="canonical"]');
    const social = document.querySelector('meta[property="og:url"]');
    if (page) {
      const url = 'https://reactlyve.com' + path;
      const link = canonical ?? document.head.appendChild(document.createElement('link'));
      link.setAttribute('rel', 'canonical');
      link.setAttribute('href', url);
      const meta = social ?? document.head.appendChild(document.createElement('meta'));
      meta.setAttribute('property', 'og:url');
      meta.setAttribute('content', url);
    } else {
      canonical?.remove();
      social?.remove();
    }
  }, [pathname]);
  return null;
}

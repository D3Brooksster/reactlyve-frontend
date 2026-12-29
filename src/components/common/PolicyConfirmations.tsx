import { useEffect, useRef, useState } from 'react';
import { localPolicyLink } from '../../utils/policyLinks';

export default function PolicyConfirmations() {
  const slot = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const source = document.getElementById('policy-confirmations');
    const target = slot.current;
    if (!source || !target) return;

    // AcceptThis adds controls only for published versions. Move those nodes
    // intact so the embed keeps its event handlers and receipt status.
    const updateLinks = () => {
      for (const link of target.querySelectorAll<HTMLAnchorElement>('a[href]')) {
        const href = localPolicyLink(link.href);
        if (!href) continue;
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
    };
    const showPublished = () => {
      const controls = Array.from(source.children).filter(node =>
        node.querySelector('input[type="checkbox"]')
      );
      target.append(...controls);
      updateLinks();
      setAvailable(controls.length > 0);
    };

    if (window.AcceptThis) showPublished();
    else window.addEventListener('acceptthis:ready', showPublished, { once: true });
    // A language change can cause the SDK to replace the linked edition.
    window.addEventListener('acceptthis:change', updateLinks);
    return () => {
      window.removeEventListener('acceptthis:ready', showPublished);
      window.removeEventListener('acceptthis:change', updateLinks);
      source.append(...Array.from(target.children));
    };
  }, []);

  return (
    <section
      hidden={!available}
      className="mt-6 border-t border-neutral-200 pt-5 text-left text-sm dark:border-neutral-700"
    >
      <h2 className="font-semibold">Optional policy confirmations</h2>
      <p className="mt-1 text-neutral-600 dark:text-neutral-300">
        AcceptThis provides a receipt for each policy you choose to confirm.
      </p>
      <div
        ref={slot}
        className="mt-4 space-y-5 [overflow-wrap:anywhere] [&_a]:underline [&_button]:mt-3 [&_button]:block [&_button]:rounded-full [&_button]:bg-primary-600 [&_button]:px-4 [&_button]:py-2 [&_button]:font-semibold [&_button]:text-white [&_button:disabled]:opacity-50 [&_input]:mr-2 [&_input]:rounded [&_input]:text-primary-600 [&_[role=status]]:mt-2 [&_[role=status]]:block"
      />
    </section>
  );
}

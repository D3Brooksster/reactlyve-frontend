import { Link } from 'react-router-dom';

export default function Brand() {
  return (
    <Link
      to="/"
      aria-label="Reactlyve home"
      className="inline-flex shrink-0 items-center gap-2 rounded-lg text-[1.45rem] font-extrabold tracking-[-0.055em] text-neutral-900 max-[370px]:text-xl sm:text-[1.65rem] dark:text-white"
    >
      <img src="/reactlyve.svg" width="38" height="38" className="size-9 sm:size-10" alt="" />
      Reactlyve
    </Link>
  );
}

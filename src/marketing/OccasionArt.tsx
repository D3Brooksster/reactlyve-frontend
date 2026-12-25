import type { Occasion } from './occasions';

// Small, hand-drawn greeting card motifs, shared by the index and the idea picker.
function Motif({ slug }: { slug: Occasion['slug'] }) {
  switch (slug) {
    case 'birthday':
      return (
        <>
          <path fill="#fff8e8" d="M27 66h82v34H27z" />
          <path fill="#ff9aaa" d="M27 85h82v9H27z" stroke="none" />
          <path d="M18 101h100" />
          <path
            fill="#ff6081"
            d="M26 73q-5-20 9-20h65q14 0 10 20c-7 11-12-4-19 0s-10 17-18 10-7-15-17-10-14 10-20 3-6 3-10-3Z"
          />
          {[46, 68, 90].map((x, i) => (
            <g key={x} transform={'translate(' + x + ' ' + (i === 1 ? -6 : 0) + ')'}>
              <path fill="#ac9aff" d={'M-4 53V34h8v19' + (i === 1 ? 'v6h-8v-6' : 'Z')} />
              <path fill="#ffbf32" d="M0 28q-12-3 0-17 12 14 0 17Z" />
            </g>
          ))}
        </>
      );
    case 'long-distance':
      return (
        <>
          <path d="M10 87C17 65 47 80 32 97S8 70 62 61" fill="none" strokeDasharray="4 7" />
          <path fill="white" d="M22 39 121 16 86 100 64 66 44 83 45 54Z" />
          <path fill="#9a82e9" d="M45 54 121 16 64 66 44 83Z" />
          <path
            fill="#fc5c80"
            d="M98 57c-8-11-18 0-7 10l6 5 8-9c7-10-4-13-7-6Z"
            strokeWidth="2.4"
            transform="translate(-14 4) rotate(-15 98 57)"
          />
        </>
      );
    case 'valentines-day':
      return (
        <>
          <path fill="#ffbc3d" d="M17 52 67 14l51 38v48H17z" />
          <path fill="white" d="M31 22h74v69H31z" />
          <path fill="#f53d68" d="M68 65C25 41 57 21 68 40 83 20 108 43 68 65Z" />
          <path fill="#ff96aa" d="M17 52 67 80l51-28v48H17z" />
          <path fill="#ffb5c4" d="M17 100 62 70q6-4 12 0l44 30Z" />
        </>
      );
    case 'gift-reveal':
      return (
        <>
          <path fill="#ff6384" d="M68 43C17 46 15-5 49 20Q60 29 68 43C108-21 134 47 68 43Z" />
          <path fill="#ffe6a0" d="M28 50h80v50H28z" />
          <path fill="#ffc34d" d="M22 42h92v18H22z" />
          <path fill="#ff6384" d="M59 42h18v58H59z" />
          <path fill="none" d="M33 69v12m0 7v3" stroke="#fff" />
        </>
      );
    case 'mothers-day':
      return (
        <>
          <path d="M68 101 37 37m31 64 28-65m-28 65V38" fill="none" />
          {[36, 68, 100].map((x, i) => (
            <g key={x} transform={'translate(' + x + ' ' + (i === 1 ? 24 : 43) + ')'}>
              <path
                fill={i === 1 ? '#ff6384' : '#fff6d9'}
                d="M-10-9C-13-26 14-26 10-9 28-11 26 11 10 9 13 26-14 26-10 9-27 12-27-12-10-9Z"
              />
              <circle r="6" fill="#ffc34d" />
            </g>
          ))}
          <path fill="#7dddd0" d="M35 62 70 77 103 56 76 105H60Z" />
          <path d="M55 89h27" />
        </>
      );
    case 'fathers-day':
      return (
        <>
          <path fill="#fff9ec" d="M88 50c43-18 44 38-2 31V70c30 1 26-19 2-10Z" />
          <path fill="#ffbe41" d="M23 42h70v35q0 22-35 22T23 77Z" />
          <path fill="#ff6081" d="M58 82C25 62 49 48 58 63 68 48 92 62 58 82Z" />
          <path fill="none" d="M45 33q5-5 0-10t0-10m23 20q5-5 0-10t0-10M15 100h87" />
        </>
      );
  }
}

export default function OccasionArt({ slug }: { slug: Occasion['slug'] }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 184 134"
      className="occasion-art"
      stroke="#292035"
      strokeWidth="3.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g transform="translate(24 9) rotate(-7 68 58)">
        <Motif slug={slug} />
      </g>
      <path d="m16 26 9 7m2-20 4 10m131 71 8 5m-14 4 4 8" stroke="#292035" />
      <path
        d="m151 13 3 10 10 3-10 3-3 10-3-10-10-3 10-3ZM19 91l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"
        fill="white"
        strokeWidth="2.5"
      />
    </svg>
  );
}

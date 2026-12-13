// მენიუს ხატულები: home (მასკოტი) და სენდვიჩი.

// home.png ფაილების შეცვლისას გაზარდეთ V, რომ ბრაუზერმა ძველი ქეში არ აჩვენოს.
const V = 4;

// მასკოტი 36x36 — 1x/2x/3x ვერსიები, რომ iPhone-ზეც მკვეთრი იყოს.
export function HomeIcon() {
  const base = "/icons/ui/home";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${base}.png?v=${V}`}
      srcSet={`${base}.png?v=${V} 1x, ${base}@2x.png?v=${V} 2x, ${base}@3x.png?v=${V} 3x`}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={36}
      height={36}
      className="block w-9 h-9 max-w-none"
    />
  );
}

// სენდვიჩი 25x25 — სამი ხაზი, ბრენდის იისფერი (ფერი = text-marker).
export function SandwichIcon() {
  return (
    <svg
      width="25"
      height="25"
      viewBox="0 0 25 25"
      aria-hidden="true"
      fill="currentColor"
      className="block text-marker"
    >
      <rect x="0" y="4" width="25" height="3" rx="1.5" />
      <rect x="0" y="11" width="25" height="3" rx="1.5" />
      <rect x="0" y="18" width="25" height="3" rx="1.5" />
    </svg>
  );
}

// cert (მოსწავლის მენიუ) — 32.4px (home-ის ზომას -10%), 1x/2x/3x ვერსიები.
export function CertIcon() {
  const base = "/icons/ui/cert";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${base}.png?v=${V}`}
      srcSet={`${base}.png?v=${V} 1x, ${base}@2x.png?v=${V} 2x, ${base}@3x.png?v=${V} 3x`}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={32}
      height={32}
      className="block w-[32.4px] h-[32.4px] max-w-none"
    />
  );
}

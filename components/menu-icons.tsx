// მენიუს ხატულები: home (მასკოტი) და სენდვიჩი.

// home.png ფაილების შეცვლისას გაზარდეთ V, რომ ბრაუზერმა ძველი ქეში არ აჩვენოს.
const V = 1;

// მასკოტი 20x20 — 1x/2x/3x ვერსიები, რომ iPhone-ზეც მკვეთრი იყოს.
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
      width={20}
      height={20}
      className="block w-5 h-5 max-w-none"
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

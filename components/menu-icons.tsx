import { MaskIcon } from "@/components/ui-icon";

// მენიუს ხატულები: home (მასკოტი), სენდვიჩი და cert.

// home-live.svg-ის შეცვლისას გაზარდეთ V, რომ ბრაუზერმა ძველი ქეში არ აჩვენოს.
const V = 1;

// მასკოტი 36x36 — ანასტასიას მოძრავი ვერსია (თვალებს ახამხამებს და აქეთ-იქით იყურება).
// მოძრაობა თვითონ svg ფაილშია, 10-წამიანი წრით.
export function HomeIcon() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/icons/ui/home-live.svg?v=${V}`}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={36}
      height={36}
      className="block w-9 h-9 max-w-none"
    />
  );
}

// სენდვიჩი 20x17 — სამი ღრუ ხაზი, ბრენდის იისფერი (ფერი = text-marker).
export function SandwichIcon() {
  return (
    <svg
      width="20"
      height="17"
      viewBox="0 0 1000 846"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="44"
      className="block text-marker"
    >
      <rect x="22" y="22" width="956" height="86" rx="43" />
      <rect x="22" y="380" width="956" height="86" rx="43" />
      <rect x="22" y="738" width="956" height="86" rx="43" />
    </svg>
  );
}

// cert (მოსწავლის მენიუ) — 17x22, ფერს მენიუს პუნქტისგან იღებს (აქტიური = იისფერი).
export function CertIcon() {
  return <MaskIcon name="cert" width={17.25} height={22} className="block" />;
}

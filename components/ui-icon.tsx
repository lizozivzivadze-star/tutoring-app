type IconName =
  | "x"
  | "edit"
  | "plus"
  | "plus-menu"
  | "send-url"
  | "archive"
  | "x-lg"
  | "check"
  | "check-green"
  | "profile"
  | "red-button"
  | "log-out"
  | "write"
  | "idea"
  | "history"
  | "how-to"
  | "about"
  | "refresh"
  | "tests-done"
  | "calendar"
  | "group"
  | "pupil"
  | "topic"
  | "time"
  | "score";

// ხატულები ანასტასიას 1000x1000 ფაილებიდანაა დაპატარავებული: შიგთავსი ზუსტად
// 20x20 ველის ცენტრშია და სასურველ ზომაზეა (1x/2x/3x), ამიტომ აქ არც გადიდებაა,
// არც გადაწევა: სურათი 1:1 ისახება და არ ბუნდდება.
// ფაილების შეცვლისას გაზარდეთ ICON_V, რომ ბრაუზერმა ძველი ქეში არ აჩვენოს.
export const ICON_V = 13;

// განიერი ხატულები: 20x20-ში დანარჩენებზე პატარა ჩანდა, ამიტომ ველი უფრო განიერია
const WIDTH: Partial<Record<IconName, number>> = { group: 30, pupil: 25 };

export default function UiIcon({
  name,
  className = "",
}: {
  name: IconName;
  className?: string;
}) {
  const width = WIDTH[name] ?? 20;
  return (
    <span
      aria-hidden="true"
      className={`relative inline-block shrink-0 align-middle ${className}`}
      style={{ width, height: 20, lineHeight: 0 }}
    >
      <IconImg name={name} size={20} width={width} />
    </span>
  );
}

// ფერადი ან სხვა ზომის ხატულის სურათი (ვარსკვლავები, მეილის აპები)
export function IconImg({ name, size, width = size }: { name: string; size: number; width?: number }) {
  const base = `/icons/ui/${name}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${base}.png?v=${ICON_V}`}
      srcSet={`${base}.png?v=${ICON_V} 1x, ${base}@2x.png?v=${ICON_V} 2x, ${base}@3x.png?v=${ICON_V} 3x`}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={width}
      height={size}
      style={{ width, height: size, maxWidth: "none", display: "block" }}
    />
  );
}

// ხატულა, რომელიც ფერს ტექსტისგან იღებს (currentColor)
export function MaskIcon({
  name,
  width,
  height,
  className = "",
}: {
  name: string;
  width: number;
  height: number;
  className?: string;
}) {
  const mask = `url(/icons/ui/${name}@3x.png?v=${ICON_V}) center / 100% 100% no-repeat`;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{ width, height, WebkitMask: mask, mask }}
    />
  );
}

// დაკეტილი ტესტი (სიებში, სათაურის წინ)
export function LockIcon() {
  return <MaskIcon name="lock" width={13} height={13} className="align-[-1px] mr-[3px]" />;
}

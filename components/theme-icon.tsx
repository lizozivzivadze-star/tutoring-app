// თემის icon წრის სახით (კვადრატულ სურათს კუთხეები ეჭრება).
// დაჭერაზე არაფერი ხდება (არ იხსნება, არ დიდდება).
// icon თუ არ აქვს, ჩანს ღია იისფერი dummy წრე.
export default function ThemeIcon({
  themeId,
  iconUpdatedAt,
  className = "",
}: {
  themeId: string;
  iconUpdatedAt?: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none select-none shrink-0 overflow-hidden rounded-full border border-paper-line ${
        iconUpdatedAt ? "bg-white" : "bg-paper-line"
      } ${className}`}
    >
      {iconUpdatedAt && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/themes/${themeId}/icon?v=${new Date(iconUpdatedAt).getTime()}`}
          alt=""
          draggable={false}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      )}
    </span>
  );
}

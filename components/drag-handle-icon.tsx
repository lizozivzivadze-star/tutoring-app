// გადაადგილების ხატულა (⠿-ის მაგივრად): SVG, ამიტომ ყველა ეკრანზე ერთნაირად
// მკვეთრია და ფონტზე არ არის დამოკიდებული. ზომა: 20×20, როგორც სხვა ხატულები.
export default function DragHandleIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      {[6.75, 13.25].map((x) =>
        [4.735, 10, 15.265].map((y) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1.235" />
        ))
      )}
    </svg>
  );
}

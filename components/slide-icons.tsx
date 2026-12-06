"use client";

// ზოლის პიქტოგრამები, რომლებიც 6-წერტილას დაჭერით გამოსრიალდება
// (მარჯვნიდან მარცხნივ) და მეორე დაჭერით უკან შესრიალდება.
// დახურულ მდგომარეობაში ადგილს არ იკავებს და დაჭერაც არ შეიძლება.
export default function SlideIcons({
  open,
  className = "gap-2",
  children,
}: {
  open: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`grid shrink-0 transition-[grid-template-columns] duration-300 ease-out ${
        open ? "grid-cols-[1fr]" : "grid-cols-[0fr]"
      }`}
    >
      <div className="min-w-0 overflow-hidden">
        <div
          inert={!open}
          aria-hidden={!open}
          className={`flex items-center transition-transform duration-300 ease-out ${className} ${
            open ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

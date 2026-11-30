export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" className="animate-pulse space-y-10">
      <span className="sr-only">Wird geladen …</span>
      <div className="h-3 w-32 rounded-sm bg-sunken" />
      <div className="h-12 w-2/3 max-w-lg rounded-sm bg-sunken" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[4/5] rounded-(--radius-card) bg-sunken" />
        ))}
      </div>
    </div>
  );
}

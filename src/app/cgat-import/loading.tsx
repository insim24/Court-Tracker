// See src/app/loading.tsx for why this exists.
export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10" aria-busy="true">
      <div className="flex flex-col gap-2">
        <div className="skeleton h-8 w-56" />
        <div className="skeleton h-4 w-96 max-w-full" />
      </div>
      <div className="skeleton h-10 w-full rounded-full sm:w-72" />
      <div className="skeleton h-28" />
      <span className="sr-only">Loading…</span>
    </main>
  );
}

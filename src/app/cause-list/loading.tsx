// See src/app/loading.tsx for why this exists.
export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:py-10" aria-busy="true">
      <div className="flex flex-col gap-2">
        <div className="skeleton h-8 w-60" />
        <div className="skeleton h-4 w-80 max-w-full" />
      </div>
      <div className="skeleton h-10 w-full rounded-full sm:w-72" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <div className="skeleton h-44" />
              <div className="skeleton h-40" />
            </div>
            <div className="skeleton h-80" />
          </div>
          <div className="skeleton h-40" />
        </div>
        <div className="skeleton h-64" />
      </div>
      <span className="sr-only">Loading the cause list…</span>
    </main>
  );
}

// See src/app/loading.tsx for why this exists.
export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 lg:py-8" aria-busy="true">
      <div className="flex flex-col gap-2">
        <div className="skeleton h-8 w-60" />
        <div className="skeleton h-4 w-80 max-w-full" />
      </div>
      <div className="skeleton h-28 w-full sm:h-20" />
      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-5 sm:gap-6">
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            <div className="skeleton h-28" />
            <div className="skeleton h-28" />
          </div>
          <div className="skeleton h-48" />
          <div className="skeleton h-64" />
        </div>
        <div className="hidden flex-col gap-5 lg:flex">
          <div className="skeleton h-80" />
          <div className="skeleton h-48" />
        </div>
      </div>
      <span className="sr-only">Loading the cause list…</span>
    </main>
  );
}

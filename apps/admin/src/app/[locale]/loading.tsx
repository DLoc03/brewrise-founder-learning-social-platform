export default function Loading() {
  return <main className="mx-auto max-w-7xl px-3 py-6 sm:px-6 sm:py-8" aria-busy="true"><div className="h-9 w-64 rounded-xl bg-navy/10" /><div className="mt-6 grid gap-4 sm:grid-cols-3">{[0,1,2].map(i=><div key={i} className="h-32 rounded-3xl bg-white" />)}</div></main>;
}

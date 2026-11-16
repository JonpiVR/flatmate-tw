type Doc = { title: string; updated: string; draft: string; sections: { h: string; p: string[] }[] };

export default function LegalDoc({ doc }: { doc: Doc }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">{doc.title}</h1>
      <p className="mb-4 text-sm text-stone-500">{doc.updated}</p>
      <p className="mb-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{doc.draft}</p>
      {doc.sections.map((s) => (
        <section key={s.h} className="mb-5">
          <h2 className="mb-1 font-semibold">{s.h}</h2>
          {s.p.map((p, i) => (
            <p key={i} className="mb-2 leading-relaxed text-stone-700">{p}</p>
          ))}
        </section>
      ))}
    </main>
  );
}

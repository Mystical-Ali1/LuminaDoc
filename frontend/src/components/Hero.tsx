const SAMPLE_PARAGRAPH = `Pursuant to Section 4.2 of the governing agreement, the Committee has determined that all counterparties engaged in cross-border settlement activities shall, as of the effective date, be subject to enhanced disclosure requirements including but not limited to quarterly capital adequacy attestations, material risk exposure summaries, and independently audited liquidity coverage ratios. Failure to comply within the ninety (90) day cure period outlined herein may result in suspension of settlement privileges and referral to the appropriate regulatory authority for further action.`;

const SAMPLE_BULLETS = [
  "New disclosure rules apply to cross-border settlement counterparties",
  "Quarterly capital + liquidity attestations now required",
  "90-day cure period before privileges are suspended",
];

export default function Hero() {
  return (
    <section className="ink-texture relative overflow-hidden border-b border-ink-line px-6 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-seal">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-seal" />
          Document intelligence
        </div>

        <h1 className="max-w-3xl font-[family-name:var(--font-display)] text-5xl leading-[1.05] font-semibold text-parchment sm:text-6xl">
          Dense reports go in.
          <br />
          <span className="italic text-slate">Clarity comes out.</span>
        </h1>

        <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate">
          LuminaDoc reads your official reports and technical documents, then hands back
          exactly what matters — smart bullet points, key details, nothing you have to dig for.
        </p>

        {/* Signature element: literal paragraph -> bullet compression */}
        <div className="mt-16 grid grid-cols-1 gap-0 overflow-hidden rounded-lg border border-ink-line md:grid-cols-2">
          <div className="border-b border-ink-line bg-ink-raised p-6 md:border-r md:border-b-0">
            <div className="mb-4 font-mono text-xs uppercase tracking-[0.15em] text-slate-dim">
              Before — 612 characters
            </div>
            <p className="font-[family-name:var(--font-display)] text-sm leading-relaxed text-slate">
              {SAMPLE_PARAGRAPH}
            </p>
          </div>

          <div className="bg-parchment p-6">
            <div className="mb-4 flex items-center justify-between font-mono text-xs uppercase tracking-[0.15em] text-slate-dim">
              <span>After — 3 bullets</span>
              <span className="text-seal">−82%</span>
            </div>
            <ul className="space-y-3">
              {SAMPLE_BULLETS.map((bullet, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-seal" />
                  <span className="font-[family-name:var(--font-display)] text-sm leading-relaxed text-ink">
                    {bullet}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

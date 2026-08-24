import Hero from "@/components/Hero";
import Summarizer from "@/components/Summarizer";

export default function Home() {
  return (
    <main className="flex-1">
      <Hero />
      <Summarizer />
      <footer className="px-6 py-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between font-mono text-xs text-slate-dim">
          <span>LuminaDoc</span>
          <span>Built with FastAPI + OpenAI</span>
        </div>
      </footer>
    </main>
  );
}

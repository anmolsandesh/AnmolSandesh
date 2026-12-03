export default function Home() {
  return (
    <div className="min-h-dvh flex flex-col">
      {/* Top Edition Bar */}
      <header className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>राष्ट्रीय डिजिटल संस्करण • anmolsandesh.org</span>
          <span>वेब • मोबाइल वेब • एंड्रॉइड PWA रेडी</span>
        </div>

        {/* Masthead */}
        <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8 text-center border-t border-border/60">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent mb-2">
            सत्य, संवेदना और संवाद
          </p>
          <h1 className="masthead-title font-bold tracking-tight text-foreground">
            अनमोल संदेश <span className="text-accent font-normal">|</span> Anmol Sandesh
          </h1>
          <p className="mt-2 text-sm sm:text-base text-muted max-w-2xl mx-auto">
            भारतीय डिजिटल समाचार एवं पत्रकारिता मंच — तेज़, विश्वसनीय और हर स्क्रीन के लिए तैयार।
          </p>
        </div>
      </header>

      {/* Main Status Shell */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 sm:py-12">
        <section
          aria-labelledby="setup-status-heading"
          className="@container rounded-xl border border-border bg-surface p-6 sm:p-8 shadow-xs"
        >
          <div className="flex flex-col @lg:flex-row @lg:items-center @lg:justify-between gap-6">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-accent-muted px-3 py-1 text-xs font-semibold text-accent">
                <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
                प्रोजेक्ट फ़ाउंडेशन सक्रिय
              </span>
              <h2
                id="setup-status-heading"
                className="mt-3 font-serif text-xl sm:text-2xl font-bold text-foreground"
              >
                AnmolSandesh.org डेवलपमेंट के लिए तैयार है
              </h2>
              <p className="mt-2 text-sm sm:text-base text-muted max-w-2xl leading-relaxed">
                यह प्लेटफॉर्म सिंगल कोडबेस आर्किटेक्चर (Next.js App Router + TypeScript + Tailwind CSS +
                PWA) पर सेटअप किया गया है, ताकि एक ही कोड डेस्कटॉप वेब, मोबाइल वेब और भविष्य के
                एंड्रॉइड ऐप (TWA / Capacitor) पर काम कर सके।
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 @lg:grid-cols-1 gap-3 shrink-0 text-sm">
              <div className="rounded-lg border border-border bg-background px-4 py-3">
                <dt className="text-xs text-muted">सोर्स कोड</dt>
                <dd className="font-semibold text-foreground">GitHub (main)</dd>
              </div>
              <div className="rounded-lg border border-border bg-background px-4 py-3">
                <dt className="text-xs text-muted">होस्टिंग</dt>
                <dd className="font-semibold text-foreground">Hostinger (Mumbai)</dd>
              </div>
              <div className="rounded-lg border border-border bg-background px-4 py-3">
                <dt className="text-xs text-muted">प्लेटफॉर्म</dt>
                <dd className="font-semibold text-foreground">Web + Mobile + Android</dd>
              </div>
            </dl>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-surface py-5 text-center text-xs text-muted">
        <div className="mx-auto max-w-6xl px-4">
          © 2026 Anmol Sandesh (anmolsandesh.org). सर्व अधिकार सुरक्षित।
        </div>
      </footer>
    </div>
  );
}

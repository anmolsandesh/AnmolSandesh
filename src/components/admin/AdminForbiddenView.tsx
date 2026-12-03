import Link from "next/link";

interface AdminForbiddenViewProps {
  roleLabel: string;
  pathname: string;
}

export function AdminForbiddenView({
  roleLabel,
  pathname,
}: AdminForbiddenViewProps) {
  return (
    <div className="max-w-xl mx-auto my-8 rounded-2xl border border-red-300 dark:border-red-900 bg-surface p-6 sm:p-8 text-center space-y-4">
      <div className="mx-auto size-12 rounded-full bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 flex items-center justify-center font-bold text-xl">
        403
      </div>
      <h1 className="font-serif text-xl sm:text-2xl font-bold text-foreground">
        अनुमति अस्वीकृत (Access Forbidden)
      </h1>
      <p className="text-sm text-muted leading-relaxed">
        आपकी वर्तमान सत्यापित भूमिका (<strong>{roleLabel}</strong>) को पृष्ठ{" "}
        <code className="rounded bg-background px-1.5 py-0.5 text-xs">{pathname}</code>{" "}
        देखने या संपादित करने का अधिकार नहीं है।
      </p>
      <div className="pt-2 flex flex-wrap justify-center gap-3">
        <Link
          href="/admin/dashboard"
          className="min-h-[40px] inline-flex items-center rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white hover:opacity-95"
        >
          डैशबोर्ड पर वापस जाएं
        </Link>
        <Link
          href="/"
          className="min-h-[40px] inline-flex items-center rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:border-accent"
        >
          मुख्य वेबसाइट देखें
        </Link>
      </div>
    </div>
  );
}

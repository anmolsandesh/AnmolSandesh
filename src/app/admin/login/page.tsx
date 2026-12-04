"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { sanitizeAppNextPath } from "@/lib/auth/route-guard";

interface ApiLoginResponse {
  ok?: boolean;
  data?: {
    redirectTo?: string;
  };
  error?: {
    code?: string;
    message?: string;
  };
}

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  unauthorized_google_account:
    "यह Google खाता अनमोल संदेश CMS प्रशासन के लिए अधिकृत नहीं है। कृपया केवल अधिकृत व्यवस्थापक ईमेल से प्रयास करें।",
  email_not_verified:
    "आपके Google खाते का ईमेल सत्यापित (verified) नहीं है।",
  account_not_bootstrapped:
    "अधिकृत Google खाता अभी सर्वर डेटाबेस में सक्रिय नहीं किया गया है। कृपया एडमिन बूटस्ट्रैप पूर्ण करें।",
  account_inactive:
    "यह प्रशासक खाता वर्तमान में निष्क्रिय है।",
  account_locked:
    "सुरक्षा कारणों से यह खाता अस्थायी रूप से लॉक है। कृपया कुछ समय बाद पुनः प्रयास करें।",
  google_subject_mismatch:
    "Google खाता पहचान सत्यापन विफल रहा। किसी असंगत खाते से लिंक करने का प्रयास अस्वीकृत किया गया।",
  oauth_state_invalid:
    "OAuth सुरक्षा सत्र (state/PKCE) समाप्त हो गया या अमान्य है। कृपया पुनः प्रयास करें।",
  oauth_token_invalid:
    "Google पहचान टोकन सत्यापित नहीं हो सका। कृपया पुनः प्रयास करें।",
  google_cancelled:
    "Google साइन-इन रद्द कर दिया गया।",
  oauth_provider_error:
    "Google प्रमाणीकरण प्रदाता ने त्रुटि लौटाई। कृपया पुनः प्रयास करें।",
  oauth_not_configured:
    "सर्वर पर Google OAuth अभी कॉन्फ़िगर नहीं है। कृपया GOOGLE_CLIENT_ID / SECRET / REDIRECT_URI सेट करें।",
  auth_storage_unavailable:
    "प्रमाणीकरण डेटाबेस वर्तमान में उपलब्ध नहीं है। कृपया MySQL कनेक्शन स्थिति जांचें।",
  rate_limited:
    "बहुत अधिक लॉगिन प्रयास। कृपया कुछ मिनट बाद पुनः प्रयास करें।",
};

export default function AdminLoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleRedirecting, setGoogleRedirecting] = useState(false);
  const [formErrorMessage, setFormErrorMessage] = useState<string | null>(null);

  const oauthErrorParam = searchParams.get("error")?.trim().toLowerCase() ?? "";
  const oauthErrorMessage = oauthErrorParam
    ? (OAUTH_ERROR_MESSAGES[oauthErrorParam] ??
        "Google साइन-इन पूरा नहीं हो सका। कृपया पुनः प्रयास करें।")
    : null;

  const activeErrorMessage = formErrorMessage ?? oauthErrorMessage;
  const targetPath = sanitizeAppNextPath(searchParams.get("next"), "/admin/dashboard");
  const googleAuthHref =
    targetPath && targetPath !== "/admin/dashboard"
      ? `/api/auth/google?next=${encodeURIComponent(targetPath)}`
      : "/api/auth/google";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormErrorMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormErrorMessage("कृपया मान्य संपादकीय ईमेल पता दर्ज करें।");
      return;
    }
    if (!password) {
      setFormErrorMessage("कृपया अपना पासवर्ड दर्ज करें।");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      const payload = (await response.json().catch(() => null)) as ApiLoginResponse | null;

      if (!response.ok || !payload?.ok) {
        if (response.status === 503) {
          setFormErrorMessage(
            payload?.error?.message ||
              "प्रमाणीकरण डेटाबेस वर्तमान में कॉन्फ़िगर नहीं है। कृपया सर्वर MySQL स्थिति जांचें।",
          );
        } else if (response.status === 423 || response.status === 429) {
          setFormErrorMessage(
            payload?.error?.message ||
              "अस्थायी सुरक्षा रोक सक्रिय है। कृपया कुछ समय बाद पुनः प्रयास करें।",
          );
        } else {
          setFormErrorMessage(
            payload?.error?.message || "अमान्य ईमेल या पासवर्ड। कृपया पुनः प्रयास करें।",
          );
        }
        return;
      }

      router.push(payload.data?.redirectTo || targetPath);
      router.refresh();
    } catch {
      setFormErrorMessage("सर्वर से संपर्क नहीं हो सका। कृपया नेटवर्क या सर्वर स्थिति जांचें।");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-background">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-lg space-y-5">
        <div className="text-center space-y-1">
          <div className="mx-auto inline-flex rounded-xl bg-white px-3 py-2 border border-border shadow-2xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/brand/anmol-sandesh-logo.png"
              alt="अनमोल संदेश डिजिटल"
              className="h-14 w-auto object-contain"
            />
          </div>
          <h1 className="font-serif text-2xl font-bold text-foreground pt-2">
            अनमोल संदेश न्यूज़रूम CMS
          </h1>
          <p className="text-xs text-muted">
            सुरक्षित संपादकीय व प्रशासन लॉगिन
          </p>
        </div>

        <div
          role="note"
          className="rounded-xl border border-border bg-background p-3.5 text-xs text-muted leading-relaxed"
        >
          केवल अधिकृत अनमोल संदेश प्रशासक और संपादकीय टीम ही प्रवेश कर सकते हैं। सभी सत्र
          सर्वर-सत्यापित HTTP-only कुकीज़ और ऑडिट लॉग द्वारा सुरक्षित हैं।
        </div>

        {activeErrorMessage && (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs font-medium text-red-900 dark:text-red-200"
          >
            {activeErrorMessage}
          </div>
        )}

        {/* Primary Google OAuth Admin Sign-In */}
        <div className="space-y-2">
          <a
            href={googleAuthHref}
            onClick={() => setGoogleRedirecting(true)}
            aria-disabled={submitting || googleRedirecting}
            className={`w-full min-h-[48px] rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground hover:border-accent hover:bg-surface transition-colors flex items-center justify-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              submitting || googleRedirecting ? "pointer-events-none opacity-60" : ""
            }`}
          >
            <svg
              aria-hidden="true"
              className="size-5 shrink-0"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            <span>
              {googleRedirecting
                ? "Google पर जा रहे हैं..."
                : "Continue with Google (अधिकृत एडमिन प्रवेश)"}
            </span>
          </a>
        </div>

        <div className="relative flex items-center py-1" aria-hidden="true">
          <div className="grow border-t border-border" />
          <span className="shrink px-3 text-[11px] font-medium text-muted">
            अथवा पंजीकृत ईमेल व पासवर्ड से
          </span>
          <div className="grow border-t border-border" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold mb-1.5">
              पंजीकृत ईमेल (Email)
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              enterKeyHint="next"
              required
              disabled={submitting || googleRedirecting}
              placeholder="name@anmolsandesh.org"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (formErrorMessage) setFormErrorMessage(null);
              }}
              className="w-full min-h-[48px] rounded-lg border border-border bg-background px-3 py-2.5 text-base disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-xs font-semibold">
                पासवर्ड (Password)
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? "पासवर्ड छिपाएं" : "पासवर्ड दिखाएं"}
                className="text-xs font-medium text-accent hover:underline cursor-pointer px-1 py-0.5"
              >
                {showPassword ? "छिपाएं" : "दिखाएं"}
              </button>
            </div>
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              disabled={submitting || googleRedirecting}
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (formErrorMessage) setFormErrorMessage(null);
              }}
              className="w-full min-h-[48px] rounded-lg border border-border bg-background px-3 py-2.5 text-base disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || googleRedirecting}
            className="w-full min-h-[48px] rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {submitting ? "सत्यापन हो रहा है..." : "ईमेल व पासवर्ड से प्रवेश करें →"}
          </button>
        </form>

        <div className="pt-2 border-t border-border text-center">
          <Link href="/" className="text-xs font-semibold text-accent hover:underline">
            ← मुख्य वेबसाइट (Anmol Sandesh) पर वापस जाएं
          </Link>
        </div>
      </div>
    </div>
  );
}

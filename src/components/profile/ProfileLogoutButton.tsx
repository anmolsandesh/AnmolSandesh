"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ProfileLogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      router.push("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleLogout}
      className="min-h-[40px] rounded-lg border border-red-300 px-4 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer disabled:opacity-50"
    >
      {busy ? "लॉगआउट हो रहा है..." : "लॉगआउट (Logout)"}
    </button>
  );
}

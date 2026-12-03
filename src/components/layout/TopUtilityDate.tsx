"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

function getClientDate(): string {
  try {
    return new Intl.DateTimeFormat("hi-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  } catch {
    return "दैनिक डिजिटल संस्करण";
  }
}

export function TopUtilityDate() {
  const dateLabel = useSyncExternalStore(
    emptySubscribe,
    getClientDate,
    () => "दैनिक डिजिटल संस्करण",
  );

  return <span className="truncate">{dateLabel}</span>;
}

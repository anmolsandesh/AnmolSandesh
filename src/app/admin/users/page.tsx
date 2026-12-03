"use client";

import { useState } from "react";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  ALL_ADMIN_ROLES,
  hasPermission,
  ROLE_METADATA,
} from "@/lib/admin/permissions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import type { AdminRole, AdminUser } from "@/types/admin";

export default function AdminUsersPage() {
  const { activeRole, users, upsertUser, toggleUserStatus } = useAdmin();
  const canManage = hasPermission(activeRole, "users:manage");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("reporter");
  const [department, setDepartment] = useState("संपादकीय डेस्क");
  const [toggleUserId, setToggleUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  function startEdit(u: AdminUser) {
    setEditingId(u.id);
    setName(u.name);
    setEmail(u.email);
    setRole(u.role);
    setDepartment(u.department);
  }

  function resetForm() {
    setEditingId(null);
    setName("");
    setEmail("");
    setRole("reporter");
    setDepartment("संपादकीय डेस्क");
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !name.trim() || !email.trim()) return;

    const existing = users.find((u) => u.id === editingId);
    upsertUser({
      id: editingId ?? `usr-${Date.now()}`,
      name: name.trim(),
      email: email.trim(),
      role,
      status: existing?.status ?? "active",
      department: department.trim() || "संपादकीय डेस्क",
      lastActiveLabel: existing?.lastActiveLabel ?? "अभी बनाया गया (डेमो)",
      isDemo: true,
    });

    setNotice(`डेमो उपयोगकर्ता “${name.trim()}” सूची में अपडेट हुआ।`);
    resetForm();
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl font-bold text-foreground">
          उपयोगकर्ता और भूमिका प्रबंधन (Users & RBAC)
        </h1>
        <p className="mt-1 text-xs text-muted">
          यह केवल UI प्रदर्शन हेतु डेमो डायरेक्टरी है — इस चरण में वास्तविक पासवर्ड या उपयोगकर्ता डेटाबेस स्टोरेज नहीं है।
        </p>
      </div>

      {!canManage && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200"
        >
          केवल Super Admin और Administrator भूमिकाओं को उपयोगकर्ता प्रबंधन की अनुमति है।
        </div>
      )}

      {notice && (
        <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {notice}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          tabIndex={0}
          role="region"
          aria-label="डेमो उपयोगकर्ता सूची"
          className="lg:col-span-8 overflow-auto rounded-2xl border border-border bg-surface shadow-xs"
        >
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[660px]">
            <thead className="bg-background border-b border-border text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">नाम व ईमेल</th>
                <th scope="col" className="px-3 py-3 font-semibold">भूमिका (Role)</th>
                <th scope="col" className="px-3 py-3 font-semibold">विभाग</th>
                <th scope="col" className="px-3 py-3 font-semibold">स्थिति</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">कार्य</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id}>
                  <th scope="row" className="px-4 py-3 font-normal">
                    <p className="font-bold text-foreground">{u.name}</p>
                    <p className="text-[11px] text-muted">{u.email}</p>
                  </th>
                  <td className="px-3 py-3 text-xs">
                    <p className="font-semibold text-foreground">{ROLE_METADATA[u.role].label}</p>
                    <p className="text-[11px] text-muted">{ROLE_METADATA[u.role].hindiLabel}</p>
                  </td>
                  <td className="px-3 py-3 text-xs text-muted">{u.department}</td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        u.status === "active"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200"
                          : "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {u.status === "active" ? "सक्रिय" : "निष्क्रिय"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2 text-xs">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(u)}
                          className="rounded border border-border px-2.5 py-1 font-semibold hover:border-accent cursor-pointer"
                        >
                          संपादित
                        </button>
                        <button
                          type="button"
                          onClick={() => setToggleUserId(u.id)}
                          className="rounded border border-border px-2.5 py-1 text-muted hover:text-foreground cursor-pointer"
                        >
                          {u.status === "active" ? "निष्क्रिय करें" : "सक्रिय करें"}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form
          onSubmit={handleSave}
          className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 space-y-4"
        >
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            {editingId ? "उपयोगकर्ता संपादित करें" : "नया डेमो उपयोगकर्ता जोड़ें"}
          </h2>

          <div>
            <label htmlFor="usr-name" className="block text-xs font-semibold mb-1">
              नाम <span className="text-accent">*</span>
            </label>
            <input
              id="usr-name"
              type="text"
              required
              disabled={!canManage}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="usr-email" className="block text-xs font-semibold mb-1">
              ईमेल <span className="text-accent">*</span>
            </label>
            <input
              id="usr-email"
              type="email"
              required
              disabled={!canManage}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="usr-role" className="block text-xs font-semibold mb-1">
              भूमिका (Role)
            </label>
            <select
              id="usr-role"
              disabled={!canManage}
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
            >
              {ALL_ADMIN_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_METADATA[r].label} ({ROLE_METADATA[r].hindiLabel})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="usr-dept" className="block text-xs font-semibold mb-1">
              विभाग
            </label>
            <input
              id="usr-dept"
              type="text"
              disabled={!canManage}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!canManage}
              className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
            >
              {editingId ? "अपडेट करें" : "डेमो सूची में जोड़ें"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[40px] rounded-lg border border-border px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                रद्द करें
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Role Matrix Summary */}
      <section className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-foreground">
          भूमिका अनुमति संरचना (7 Roles — RBAC Model)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {ALL_ADMIN_ROLES.map((r) => (
            <div key={r} className="rounded-xl border border-border bg-background p-3 space-y-1">
              <p className="font-bold text-foreground">{ROLE_METADATA[r].label}</p>
              <p className="text-[11px] font-semibold text-accent">{ROLE_METADATA[r].hindiLabel}</p>
              <p className="text-[11px] text-muted leading-relaxed">
                {ROLE_METADATA[r].description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(toggleUserId)}
        title="खाता स्थिति बदलें (डेमो)"
        description="क्या आप इस डेमो उपयोगकर्ता खाते की सक्रिय/निष्क्रिय स्थिति बदलना चाहते हैं?"
        onCancel={() => setToggleUserId(null)}
        onConfirm={() => {
          if (toggleUserId) toggleUserStatus(toggleUserId);
          setToggleUserId(null);
        }}
      />
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  ASSIGNABLE_ROLE_ORDER,
  hasPermission,
  REPORTER_BEAT_CATEGORIES,
  ROLE_METADATA,
} from "@/lib/admin/permissions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import type { AdminRole, AdminUser } from "@/types/admin";

function formatRegDate(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("hi-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export default function AdminReportersPage() {
  const {
    activeRole,
    activeUser,
    articles,
    users,
    assignableAdmins,
    isLoadingCms,
    upsertUser,
    toggleUserStatus,
  } = useAdmin();

  const canManage = hasPermission(activeRole, "users:manage");
  const isMasterAdmin = activeRole === "super_admin";

  const assignableRoles: AdminRole[] = isMasterAdmin
    ? ASSIGNABLE_ROLE_ORDER
    : ["reporter", "end_user"];

  const [searchQuery, setSearchQuery] = useState("");
  const [beatFilter, setBeatFilter] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // Encodes either "role:<roleSlug>" or "beat:<REPORTER_BEAT_CATEGORY>"
  const [selectedRoleOrBeat, setSelectedRoleOrBeat] = useState<string>(
    `beat:${REPORTER_BEAT_CATEGORIES[0]}`,
  );
  const [customDesignation, setCustomDesignation] = useState<string>(
    REPORTER_BEAT_CATEGORIES[0],
  );
  const [assignedAdminId, setAssignedAdminId] = useState<string>(
    isMasterAdmin ? "" : activeUser.id,
  );

  const [assigningUserId, setAssigningUserId] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AdminUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const pendingReporterSubmissions = useMemo(
    () =>
      articles.filter(
        (a) =>
          a.status === "submitted" ||
          a.status === "in_review" ||
          a.status === "revision_requested",
      ).length,
    [articles],
  );

  const directoryUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users
      .filter((u) => u.role !== "super_admin")
      .filter((u) => {
        if (
          q &&
          !u.name.toLowerCase().includes(q) &&
          !u.email.toLowerCase().includes(q) &&
          !(u.department || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        if (beatFilter === "reporters_only") {
          return u.role === "reporter";
        }
        if (beatFilter !== "all") {
          return u.role === "reporter" && (u.department || "").includes(beatFilter);
        }
        return true;
      });
  }, [users, searchQuery, beatFilter]);

  function resolveRoleAndDesignation(): { role: AdminRole; designation: string } {
    if (selectedRoleOrBeat.startsWith("beat:")) {
      const beatLabel = selectedRoleOrBeat.slice("beat:".length);
      return {
        role: "reporter",
        designation: customDesignation.trim() || beatLabel,
      };
    }
    const roleSlug = selectedRoleOrBeat.replace(/^role:/, "") as AdminRole;
    return {
      role: roleSlug,
      designation: customDesignation.trim() || ROLE_METADATA[roleSlug].hindiLabel,
    };
  }

  function startEdit(u: AdminUser) {
    setNotice(null);
    setEditingId(u.id);
    setName(u.name);
    setEmail(u.email);
    const matchingBeat = REPORTER_BEAT_CATEGORIES.find((b) => b === u.department);
    if (u.role === "reporter" && matchingBeat) {
      setSelectedRoleOrBeat(`beat:${matchingBeat}`);
    } else {
      setSelectedRoleOrBeat(`role:${u.role}`);
    }
    setCustomDesignation(u.department || REPORTER_BEAT_CATEGORIES[0]);
    setAssignedAdminId(u.assignedAdminId ?? (isMasterAdmin ? "" : activeUser.id));
  }

  function resetForm() {
    setEditingId(null);
    setName("");
    setEmail("");
    setSelectedRoleOrBeat(`beat:${REPORTER_BEAT_CATEGORIES[0]}`);
    setCustomDesignation(REPORTER_BEAT_CATEGORIES[0]);
    setAssignedAdminId(isMasterAdmin ? "" : activeUser.id);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !name.trim() || !email.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const { role, designation } = resolveRoleAndDesignation();
      const resolvedAdminId =
        role === "administrator"
          ? null
          : isMasterAdmin
            ? assignedAdminId || null
            : activeUser.id;

      const saved = await upsertUser(
        {
          id: editingId ?? undefined,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
          assignedAdminId: resolvedAdminId,
          designation,
        },
        !editingId,
      );

      setNotice({
        type: "ok",
        text: editingId
          ? `“${saved.name}” (${saved.department}) की जानकारी सफलतापूर्वक अपडेट हुई।`
          : `Google ईमेल “${saved.email}” को ${saved.department} भूमिका सौंपी गई।`,
      });
      resetForm();
    } catch (err: unknown) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "असाइनमेंट सहेजने में त्रुटि हुई।",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickAssignAdmin(userItem: AdminUser, nextAdminId: string) {
    if (!canManage || !isMasterAdmin) return;
    setAssigningUserId(userItem.id);
    setNotice(null);
    try {
      const saved = await upsertUser(
        {
          id: userItem.id,
          name: userItem.name,
          email: userItem.email,
          role: userItem.role,
          assignedAdminId: nextAdminId || null,
          designation: userItem.department || ROLE_METADATA[userItem.role].hindiLabel,
        },
        false,
      );
      setNotice({
        type: "ok",
        text: `“${saved.name}” को ${saved.assignedAdminName ?? "सीधे Master Admin"} के अंतर्गत असाइन किया गया।`,
      });
    } catch (err: unknown) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "असाइनमेंट विफल रहा।",
      });
    } finally {
      setAssigningUserId(null);
    }
  }

  const reporterCount = users.filter((u) => u.role === "reporter").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-foreground">
              रिपोर्टर प्रबंधन व असाइन (Reporters Management)
            </h1>
            {pendingReporterSubmissions > 0 && (
              <Link
                href="/admin/reporter-desk"
                className="inline-flex items-center gap-1 rounded-full bg-[#e30900] px-2.5 py-0.5 text-xs font-bold text-white"
              >
                🔔 {pendingReporterSubmissions} लंबित खबरें
              </Link>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            Admin से लेकर जिला ब्यूरो, तहसील रिपोर्टर, ज़ोनल हेड और क्राइम रिपोर्टर श्रेणियों का सीधा आवंटन व प्रबंधन।
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/reporter-desk"
            className="rounded-lg bg-[#0c306a] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
          >
            📥 रिपोर्टर डेस्क कतार ({pendingReporterSubmissions}) →
          </Link>
          <Link
            href="/admin/users"
            className="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold hover:border-accent"
          >
            सभी उपयोगकर्ता देखें
          </Link>
        </div>
      </div>

      {!canManage && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900"
        >
          रिपोर्टर व उपयोगकर्ता आवंटन केवल Admin और Master Admin के लिए उपलब्ध है।
        </div>
      )}

      {notice && (
        <div
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.type === "err"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Search & Beat Category Filters */}
      <div className="rounded-xl border border-border bg-surface p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="rep-search" className="block text-[11px] font-semibold text-muted mb-1">
            रिपोर्टर नाम, ईमेल या बीट श्रेणी खोजें
          </label>
          <input
            id="rep-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="नाम, ईमेल या जिला ब्यूरो लिखें..."
            className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
          />
        </div>
        <div>
          <label htmlFor="rep-beat-filter" className="block text-[11px] font-semibold text-muted mb-1">
            भूमिका / रिपोर्टर श्रेणी फ़िल्टर ({reporterCount} रिपोर्टर)
          </label>
          <select
            id="rep-beat-filter"
            value={beatFilter}
            onChange={(e) => setBeatFilter(e.target.value)}
            className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">सभी स्टाफ व रिपोर्टर</option>
            <option value="reporters_only">केवल रिपोर्टर (सभी श्रेणियाँ)</option>
            {REPORTER_BEAT_CATEGORIES.map((beat) => (
              <option key={beat} value={beat.split(" (")[0]}>
                {beat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 overflow-auto rounded-2xl border border-border bg-surface shadow-xs">
          {isLoadingCms && directoryUsers.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              रिपोर्टर निर्देशिका लोड हो रही है...
            </div>
          ) : directoryUsers.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              अभी कोई रिपोर्टर या स्टाफ सदस्य इस फ़िल्टर से मेल नहीं खाता। दाईं ओर से नया रिपोर्टर असाइन करें।
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[700px]">
              <thead className="bg-background border-b border-border text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">नाम व Google ईमेल</th>
                  <th scope="col" className="px-3 py-3 font-semibold">भूमिका व रिपोर्टर श्रेणी</th>
                  <th scope="col" className="px-3 py-3 font-semibold">पर्यवेक्षक Admin</th>
                  <th scope="col" className="px-3 py-3 font-semibold">स्थिति</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {directoryUsers.map((u) => {
                  const canEditRow =
                    canManage &&
                    (isMasterAdmin ||
                      ((u.role === "reporter" || u.role === "end_user") &&
                        u.assignedAdminId === activeUser.id));

                  return (
                    <tr key={u.id}>
                      <th scope="row" className="px-4 py-3 font-normal align-top">
                        <p className="font-bold text-foreground">{u.name}</p>
                        <p className="text-[11px] text-muted">{u.email}</p>
                        <p className="mt-0.5 text-[10px] text-muted">
                          पंजीकृत: {formatRegDate(u.createdAt)}
                        </p>
                      </th>
                      <td className="px-3 py-3 text-xs align-top space-y-1">
                        <span className="inline-block rounded bg-[#eef4ff] text-[#0c306a] px-2 py-0.5 font-bold">
                          {ROLE_METADATA[u.role].label}
                        </span>
                        <p className="text-[11px] font-semibold text-foreground">
                          {u.department || ROLE_METADATA[u.role].hindiLabel}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs align-top">
                        {isMasterAdmin && u.role !== "administrator" ? (
                          <select
                            aria-label={`${u.name} पर्यवेक्षक Admin चुनें`}
                            disabled={assigningUserId === u.id}
                            value={u.assignedAdminId ?? ""}
                            onChange={(e) => void handleQuickAssignAdmin(u, e.target.value)}
                            className="w-full min-w-[155px] rounded-lg border border-border bg-background px-2 py-1 text-xs font-semibold"
                          >
                            <option value="">कोई Admin चयनित नहीं</option>
                            {assignableAdmins.map((adm) => (
                              <option key={adm.id} value={adm.id}>
                                {adm.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-muted">
                            {u.assignedAdminName ??
                              (u.role === "administrator" ? "Admin स्तर" : "अनावंटित")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            u.status === "active"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-red-50 text-red-800 border-red-200"
                          }`}
                        >
                          {u.status === "active" ? "सक्रिय" : "निलंबित"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2 text-xs align-top">
                        {canEditRow && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(u)}
                              className="rounded border border-border px-2.5 py-1 font-semibold hover:border-accent cursor-pointer"
                            >
                              संपादित
                            </button>
                            {u.id !== activeUser.id && (
                              <button
                                type="button"
                                onClick={() => setToggleTarget(u)}
                                className="rounded border border-border px-2.5 py-1 text-muted hover:text-foreground cursor-pointer"
                              >
                                {u.status === "active" ? "निलंबित" : "सक्रिय"}
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Assign Reporter / Role Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 space-y-4"
        >
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            {editingId ? "रिपोर्टर / भूमिका संपादित करें" : "नया रिपोर्टर व भूमिका असाइन करें"}
          </h2>

          <div>
            <label htmlFor="rep-name" className="block text-xs font-semibold mb-1">
              नाम <span className="text-accent">*</span>
            </label>
            <input
              id="rep-name"
              type="text"
              required
              disabled={!canManage || saving}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="रिपोर्टर या संपादक का नाम"
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="rep-email" className="block text-xs font-semibold mb-1">
              Google ईमेल <span className="text-accent">*</span>
            </label>
            <input
              id="rep-email"
              type="email"
              required
              disabled={!canManage || saving || Boolean(editingId)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="reporter@gmail.com"
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="rep-role-cat" className="block text-xs font-semibold mb-1">
              भूमिका व रिपोर्टर श्रेणी (Admin से शुरू) <span className="text-accent">*</span>
            </label>
            <select
              id="rep-role-cat"
              disabled={!canManage || saving}
              value={selectedRoleOrBeat}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedRoleOrBeat(val);
                if (val.startsWith("beat:")) {
                  setCustomDesignation(val.slice("beat:".length));
                } else {
                  const r = val.replace(/^role:/, "") as AdminRole;
                  setCustomDesignation(ROLE_METADATA[r].hindiLabel);
                }
              }}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
            >
              <optgroup label="रिपोर्टर श्रेणियाँ (Reporter Categories)">
                {REPORTER_BEAT_CATEGORIES.map((beat) => (
                  <option key={beat} value={`beat:${beat}`}>
                    {beat}
                  </option>
                ))}
              </optgroup>
              <optgroup label="स्टाफ भूमिकाएं (Admin स्तर से शुरू)">
                {assignableRoles.map((r) => (
                  <option key={r} value={`role:${r}`}>
                    {ROLE_METADATA[r].label} ({ROLE_METADATA[r].hindiLabel})
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {isMasterAdmin && selectedRoleOrBeat !== "role:administrator" && (
            <div>
              <label htmlFor="rep-admin-owner" className="block text-xs font-semibold mb-1">
                पर्यवेक्षक Admin चुनें
              </label>
              <select
                id="rep-admin-owner"
                disabled={!canManage || saving}
                value={assignedAdminId}
                onChange={(e) => setAssignedAdminId(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
              >
                <option value="">सीधे केंद्रीय डेस्क के अंतर्गत</option>
                {assignableAdmins.map((adm) => (
                  <option key={adm.id} value={adm.id}>
                    {adm.name} ({adm.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="rep-dept" className="block text-xs font-semibold mb-1">
              पदनाम / कार्यक्षेत्र (जैसे: जिला ब्यूरो - इंदौर)
            </label>
            <input
              id="rep-dept"
              type="text"
              disabled={!canManage || saving}
              value={customDesignation}
              onChange={(e) => setCustomDesignation(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!canManage || saving}
              className="min-h-[40px] rounded-lg bg-[#e30900] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
            >
              {saving ? "सहेज रहा..." : editingId ? "बदलाव सहेजें" : "रिपोर्टर असाइन करें"}
            </button>
            {editingId && (
              <button
                type="button"
                disabled={saving}
                onClick={resetForm}
                className="min-h-[40px] rounded-lg border border-border px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                रद्द करें
              </button>
            )}
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.status === "active" ? "रिपोर्टर निलंबित करें" : "खाता पुनः सक्रिय करें"}
        description={
          toggleTarget?.status === "active"
            ? `क्या आप ${toggleTarget?.name} का खाता निलंबित करना चाहते हैं?`
            : `क्या आप ${toggleTarget?.name} का खाता पुनः सक्रिय करना चाहते हैं?`
        }
        destructive={toggleTarget?.status === "active"}
        onCancel={() => setToggleTarget(null)}
        onConfirm={async () => {
          if (toggleTarget) {
            await toggleUserStatus(toggleTarget.id);
          }
          setToggleTarget(null);
        }}
      />
    </div>
  );
}

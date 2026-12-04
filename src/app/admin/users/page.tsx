"use client";

import { useEffect, useMemo, useState } from "react";
import { useAdmin } from "@/lib/admin/admin-context";
import {
  ALL_SYSTEM_ROLES,
  ASSIGNABLE_ROLE_ORDER,
  hasPermission,
  REPORTER_BEAT_CATEGORIES,
  ROLE_METADATA,
} from "@/lib/admin/permissions";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import type { AdminRole, AdminUser } from "@/types/admin";

function formatRegistrationDate(iso?: string | null): string {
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

export default function AdminUsersPage() {
  const {
    activeRole,
    activeUser,
    users,
    assignableAdmins,
    userSummary,
    isLoadingCms,
    upsertUser,
    toggleUserStatus,
  } = useAdmin();

  const canManage = hasPermission(activeRole, "users:manage");
  const isMasterAdmin = activeRole === "super_admin";

  // Assignment form excludes Master Admin (starts at Admin)
  const assignableRoleOptions: AdminRole[] = isMasterAdmin
    ? ASSIGNABLE_ROLE_ORDER
    : ["reporter", "end_user"];

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [assigningUserId, setAssigningUserId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const qRole = new URLSearchParams(window.location.search).get("role");
      if (qRole && (ALL_SYSTEM_ROLES as readonly string[]).includes(qRole)) {
        setRoleFilter(qRole);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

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
        text: `रिपोर्टर/उपयोगकर्ता “${saved.name}” को ${
          saved.assignedAdminName ?? "Master Admin स्तर"
        } को सफलतापूर्वक असाइन किया गया।`,
      });
    } catch (err: unknown) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "असाइनमेंट अपडेट विफल रहा।",
      });
    } finally {
      setAssigningUserId(null);
    }
  }

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("reporter");
  const [assignedAdminId, setAssignedAdminId] = useState<string>(
    isMasterAdmin ? "" : activeUser.id,
  );
  const [department, setDepartment] = useState("संपादकीय डेस्क");

  const [pendingSubmitConfirm, setPendingSubmitConfirm] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<AdminUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (
        q &&
        !u.name.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (statusFilter !== "all" && u.status !== statusFilter) return false;
      return true;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  function startEdit(u: AdminUser) {
    setNotice(null);
    setEditingId(u.id);
    setName(u.name);
    setEmail(u.email);
    setRole(u.role);
    setAssignedAdminId(u.assignedAdminId ?? (isMasterAdmin ? "" : activeUser.id));
    setDepartment(u.department || "संपादकीय डेस्क");
  }

  function resetForm() {
    setEditingId(null);
    setName("");
    setEmail("");
    setRole("reporter");
    setAssignedAdminId(isMasterAdmin ? "" : activeUser.id);
    setDepartment("संपादकीय डेस्क");
  }

  async function executeSave() {
    if (!canManage || !name.trim() || !email.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const resolvedAdminId =
        role === "super_admin" || role === "administrator"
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
          designation: department.trim() || ROLE_METADATA[role].hindiLabel,
        },
        !editingId,
      );

      setNotice({
        type: "ok",
        text: editingId
          ? `उपयोगकर्ता “${saved.name}” की भूमिका व पदानुक्रम सफलतापूर्वक अपडेट किए गए (सक्रिय सत्र रीफ्रेश)।`
          : `Google ईमेल “${saved.email}” को ${ROLE_METADATA[saved.role].label} भूमिका सौंपी गई।`,
      });
      resetForm();
    } catch (err: unknown) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "उपयोगकर्ता सहेजने में त्रुटि हुई।",
      });
    } finally {
      setSaving(false);
      setPendingSubmitConfirm(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !name.trim() || !email.trim()) return;

    const editingUser = editingId ? users.find((u) => u.id === editingId) : undefined;
    if (
      editingUser &&
      (editingUser.role !== role ||
        (editingUser.assignedAdminId ?? "") !== (assignedAdminId ?? ""))
    ) {
      setPendingSubmitConfirm(true);
      return;
    }

    if (!editingId && (role === "administrator" || role === "super_admin")) {
      setPendingSubmitConfirm(true);
      return;
    }

    void executeSave();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-foreground">
            उपयोगकर्ता, भूमिका और पदानुक्रम प्रबंधन (Users & Role Hierarchy)
          </h1>
          <p className="mt-1 text-xs text-muted">
            {isMasterAdmin
              ? "Master Admin: Google ईमेल के आधार पर Admin, Reporter व End User भूमिकाएं और पर्यवेक्षक पदानुक्रम प्रबंधित करें।"
              : "Admin: अपने अधीनस्थ Reporter और End User खातों का प्रबंधन करें।"}
          </p>
        </div>

        {userSummary && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold">
              कुल खाते: {userSummary.totalUsers}
            </span>
            <span className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold text-accent">
              Admins: {userSummary.activeAdmins}
            </span>
            <span className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
              Reporters: {userSummary.activeReporters}
            </span>
            <span className="rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold text-muted">
              End Users: {userSummary.activeEndUsers}
            </span>
          </div>
        )}
      </div>

      {!canManage && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200"
        >
          केवल Master Admin और Admin भूमिकाओं को उपयोगकर्ता प्रबंधन की अनुमति है।
        </div>
      )}

      {notice && (
        <div
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.type === "err"
              ? "border-red-300 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200"
              : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRoleFilter("all")}
            className={`rounded-full px-3 py-1 text-xs font-bold border cursor-pointer ${
              roleFilter === "all"
                ? "bg-[#0c306a] text-white border-[#0c306a]"
                : "bg-background text-foreground border-border"
            }`}
          >
            सभी उपयोगकर्ता ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter("reporter")}
            className={`rounded-full px-3 py-1 text-xs font-bold border cursor-pointer ${
              roleFilter === "reporter"
                ? "bg-[#e30900] text-white border-[#e30900]"
                : "bg-background text-foreground border-border"
            }`}
          >
            🎯 रिपोर्टर प्रबंधन व असाइनमेंट ({users.filter((u) => u.role === "reporter").length})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter("administrator")}
            className={`rounded-full px-3 py-1 text-xs font-bold border cursor-pointer ${
              roleFilter === "administrator"
                ? "bg-[#0c306a] text-white border-[#0c306a]"
                : "bg-background text-foreground border-border"
            }`}
          >
            Admins ({users.filter((u) => u.role === "administrator").length})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="usr-search" className="block text-[11px] font-semibold text-muted mb-1">
            नाम या Google ईमेल से खोजें
          </label>
          <input
            id="usr-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="उदा. reporter@gmail.com..."
            className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
          />
        </div>
        <div>
          <label htmlFor="usr-role-filter" className="block text-[11px] font-semibold text-muted mb-1">
            भूमिका फ़िल्टर
          </label>
          <select
            id="usr-role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">सभी भूमिकाएं</option>
            {assignableRoleOptions.map((r) => (
              <option key={r} value={r}>
                {ROLE_METADATA[r].label} ({ROLE_METADATA[r].hindiLabel})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="usr-status-filter" className="block text-[11px] font-semibold text-muted mb-1">
            खाता स्थिति फ़िल्टर
          </label>
          <select
            id="usr-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full min-h-[38px] rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">सभी स्थितियाँ</option>
            <option value="active">सक्रिय (Active)</option>
            <option value="inactive">निलंबित (Suspended)</option>
          </select>
        </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          tabIndex={0}
          role="region"
          aria-label="उपयोगकर्ता निर्देशिका"
          className="lg:col-span-8 overflow-auto rounded-2xl border border-border bg-surface shadow-xs"
        >
          {isLoadingCms && users.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              डेटाबेस से उपयोगकर्ता सूची लोड हो रही है...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                चुने गए मानदंड से कोई उपयोगकर्ता नहीं मिला।
              </p>
              <p className="text-xs text-muted">
                दाईं ओर के फ़ॉर्म से नए Google ईमेल को भूमिका सौंपें या फ़िल्टर रीसेट करें।
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[740px]">
              <thead className="bg-background border-b border-border text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">नाम व Google ईमेल</th>
                  <th scope="col" className="px-3 py-3 font-semibold">भूमिका (Role)</th>
                  <th scope="col" className="px-3 py-3 font-semibold">पर्यवेक्षक Admin</th>
                  <th scope="col" className="px-3 py-3 font-semibold">पंजीकरण व स्थिति</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === activeUser.id;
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
                          {u.googleLinked ? "✓ Google सत्यापित" : "Google प्रथम लॉगिन प्रतीक्षारत"}
                          {" • "}अंतिम: {u.lastActiveLabel}
                        </p>
                      </th>
                      <td className="px-3 py-3 text-xs align-top">
                        <p className="font-semibold text-foreground">
                          {ROLE_METADATA[u.role].label}
                        </p>
                        <p className="text-[11px] text-muted">
                          {ROLE_METADATA[u.role].hindiLabel}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs text-muted align-top">
                        {isMasterAdmin &&
                        u.role !== "super_admin" &&
                        u.role !== "administrator" ? (
                          <select
                            aria-label={`${u.name} के लिए पर्यवेक्षक Admin चुनें`}
                            disabled={assigningUserId === u.id}
                            value={u.assignedAdminId ?? ""}
                            onChange={(e) => void handleQuickAssignAdmin(u, e.target.value)}
                            className="w-full min-w-[160px] rounded-lg border border-border bg-background px-2 py-1 text-xs font-semibold text-foreground"
                          >
                            <option value="">सीधे Master Admin</option>
                            {assignableAdmins.map((adm) => (
                              <option key={adm.id} value={adm.id}>
                                {adm.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          u.assignedAdminName ??
                          (u.role === "super_admin" || u.role === "administrator"
                            ? "स्वतंत्र स्तर"
                            : "अनावंटित")
                        )}
                      </td>
                      <td className="px-3 py-3 align-top space-y-1">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            u.status === "active"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200"
                              : "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200"
                          }`}
                        >
                          {u.status === "active" ? "सक्रिय" : "निलंबित"}
                        </span>
                        <p className="text-[10px] text-muted">
                          पंजीकृत: {formatRegistrationDate(u.createdAt)}
                        </p>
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
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => setToggleTarget(u)}
                                className="rounded border border-border px-2.5 py-1 text-muted hover:text-foreground cursor-pointer"
                              >
                                {u.status === "active" ? "निलंबित करें" : "पुनः सक्रिय"}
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

        <form
          onSubmit={handleFormSubmit}
          className="lg:col-span-4 rounded-2xl border border-border bg-surface p-5 space-y-4"
        >
          <h2 className="font-serif text-lg font-bold text-foreground border-b border-border pb-2">
            {editingId ? "उपयोगकर्ता व भूमिका संपादित करें" : "Google ईमेल से भूमिका सौंपें"}
          </h2>

          <div>
            <label htmlFor="usr-name" className="block text-xs font-semibold mb-1">
              नाम <span className="text-accent">*</span>
            </label>
            <input
              id="usr-name"
              type="text"
              required
              disabled={!canManage || saving}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="पूरा नाम"
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="usr-email" className="block text-xs font-semibold mb-1">
              Google ईमेल <span className="text-accent">*</span>
            </label>
            <input
              id="usr-email"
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
            <label htmlFor="usr-role" className="block text-xs font-semibold mb-1">
              भूमिका (Role) <span className="text-accent">*</span>
            </label>
            <select
              id="usr-role"
              disabled={!canManage || saving}
              value={role}
              onChange={(e) => {
                const nextRole = e.target.value as AdminRole;
                setRole(nextRole);
                if (nextRole === "reporter") {
                  setDepartment(REPORTER_BEAT_CATEGORIES[0]);
                }
              }}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
            >
              {assignableRoleOptions.map((r) => (
                <option key={r} value={r}>
                  {ROLE_METADATA[r].label} ({ROLE_METADATA[r].hindiLabel})
                </option>
              ))}
            </select>
          </div>

          {role === "reporter" && (
            <div>
              <label htmlFor="usr-beat" className="block text-xs font-semibold mb-1">
                रिपोर्टर श्रेणी (Beat / Designation)
              </label>
              <select
                id="usr-beat"
                disabled={!canManage || saving}
                value={
                  (REPORTER_BEAT_CATEGORIES as readonly string[]).includes(department)
                    ? department
                    : REPORTER_BEAT_CATEGORIES[0]
                }
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
              >
                {REPORTER_BEAT_CATEGORIES.map((beat) => (
                  <option key={beat} value={beat}>
                    {beat}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isMasterAdmin && role !== "super_admin" && role !== "administrator" && (
            <div>
              <label htmlFor="usr-admin-owner" className="block text-xs font-semibold mb-1">
                पर्यवेक्षक Admin (पदानुक्रम आवंटन)
              </label>
              <select
                id="usr-admin-owner"
                disabled={!canManage || saving}
                value={assignedAdminId}
                onChange={(e) => setAssignedAdminId(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold"
              >
                <option value="">कोई Admin चयनित नहीं (सीधे Master Admin)</option>
                {assignableAdmins.map((adm) => (
                  <option key={adm.id} value={adm.id}>
                    {adm.name} ({adm.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="usr-dept" className="block text-xs font-semibold mb-1">
              विभाग / पदनाम
            </label>
            <input
              id="usr-dept"
              type="text"
              disabled={!canManage || saving}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!canManage || saving}
              className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
            >
              {saving ? "सहेजा जा रहा है..." : editingId ? "बदलाव सहेजें" : "भूमिका सौंपें"}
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

      {/* Role Matrix Summary */}
      <section className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <h2 className="font-serif text-lg font-bold text-foreground">
          भूमिका अनुमति संरचना (Role Hierarchy & RBAC Model)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {ALL_SYSTEM_ROLES.map((r) => (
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
        open={pendingSubmitConfirm}
        title="भूमिका / पदानुक्रम परिवर्तन की पुष्टि करें"
        description={`क्या आप “${name}” (${email}) को ${ROLE_METADATA[role].label} भूमिका प्रदान करना चाहते हैं? इसके तुरंत बाद उपयोगकर्ता के सक्रिय सत्र रीवैलिडेट / रद्द किए जाएंगे।`}
        onCancel={() => setPendingSubmitConfirm(false)}
        onConfirm={() => void executeSave()}
      />

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={
          toggleTarget?.status === "active"
            ? "उपयोगकर्ता खाता निलंबित करें?"
            : "उपयोगकर्ता खाता पुनः सक्रिय करें?"
        }
        description={
          toggleTarget?.status === "active"
            ? `क्या आप “${toggleTarget?.name}” (${toggleTarget?.email}) का प्रवेश निलंबित करना चाहते हैं? सभी सक्रिय सत्र तुरंत समाप्त कर दिए जाएंगे।`
            : `क्या आप “${toggleTarget?.name}” (${toggleTarget?.email}) को पुनः सक्रिय करना चाहते हैं?`
        }
        destructive={toggleTarget?.status === "active"}
        onCancel={() => setToggleTarget(null)}
        onConfirm={async () => {
          if (!toggleTarget) return;
          const target = toggleTarget;
          setToggleTarget(null);
          setSaving(true);
          setNotice(null);
          try {
            const updated = await toggleUserStatus(target.id);
            setNotice({
              type: "ok",
              text:
                updated.status === "active"
                  ? `उपयोगकर्ता “${updated.name}” पुनः सक्रिय किया गया।`
                  : `उपयोगकर्ता “${updated.name}” निलंबित कर दिया गया और सक्रिय सत्र रद्द हो गए।`,
            });
          } catch (err: unknown) {
            setNotice({
              type: "err",
              text: err instanceof Error ? err.message : "स्थिति अपडेट में त्रुटि हुई।",
            });
          } finally {
            setSaving(false);
          }
        }}
      />
    </div>
  );
}

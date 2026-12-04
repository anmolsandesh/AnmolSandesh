import type { AdminPermission, AdminRole } from "@/types/admin";
import type { ArticleWorkflowStatus } from "@/types/news";

export const ROLE_METADATA: Record<
  AdminRole,
  { label: string; hindiLabel: string; description: string }
> = {
  super_admin: {
    label: "Master Admin",
    hindiLabel: "मास्टर एडमिन (Super Admin)",
    description: "पूर्ण सिस्टम, उपयोगकर्ता, भूमिका पदानुक्रम, सेटिंग्स, संपादकीय व ई-पेपर नियंत्रण।",
  },
  administrator: {
    label: "Admin",
    hindiLabel: "प्रशासक (Admin)",
    description: "अधीनस्थ रिपोर्टर व उपयोगकर्ता प्रबंधन, श्रेणियाँ, सेटिंग्स और सामग्री प्रकाशन।",
  },
  editor: {
    label: "Editor",
    hindiLabel: "संपादक (Editor)",
    description: "लेखों की समीक्षा, संपादन, अनुमोदन, अस्वीकृति, प्रकाशन व संग्रह।",
  },
  sub_editor: {
    label: "Sub Editor",
    hindiLabel: "उप-संपादक (Sub Editor)",
    description: "प्रस्तुत लेखों का संपादन, समीक्षा तैयारी व ब्रेकिंग टिकर प्रबंधन।",
  },
  reporter: {
    label: "Reporter",
    hindiLabel: "संवाददाता (Reporter)",
    description: "समाचार रिपोर्ट बनाना, ड्राफ्ट संपादित करना व संपादकीय समीक्षा हेतु प्रस्तुत करना।",
  },
  content_writer: {
    label: "Content Writer",
    hindiLabel: "कंटेंट राइटर",
    description: "स्वयं के ड्राफ्ट बनाना और संपादित करना।",
  },
  epaper_manager: {
    label: "E-Paper Manager",
    hindiLabel: "ई-पेपर प्रबंधक",
    description: "दैनिक ई-पेपर संस्करण, पृष्ठ क्रम, PDF चयन व प्रकाशन प्रबंधन।",
  },
  end_user: {
    label: "End User",
    hindiLabel: "सामान्य उपयोगकर्ता (End User)",
    description: "सामान्य Google पंजीकृत पाठक खाता (प्रोफ़ाइल मात्र; कोई CMS या संपादकीय अनुमति नहीं)।",
  },
};

export const ALL_ADMIN_ROLES: AdminRole[] = [
  "super_admin",
  "administrator",
  "editor",
  "sub_editor",
  "reporter",
  "content_writer",
  "epaper_manager",
];

export const ALL_SYSTEM_ROLES: AdminRole[] = [
  ...ALL_ADMIN_ROLES,
  "end_user",
];

/**
 * Role options shown in assignment selectors (excludes Master Admin / super_admin; starts at Admin).
 */
export const ASSIGNABLE_ROLE_ORDER: AdminRole[] = [
  "administrator",
  "editor",
  "sub_editor",
  "reporter",
  "content_writer",
  "epaper_manager",
  "end_user",
];

export const REPORTER_BEAT_CATEGORIES = [
  "जिला ब्यूरो प्रमुख (District Bureau Chief)",
  "तहसील रिपोर्टर (Tehsil Reporter)",
  "ज़ोनल हेड (Zonal Head)",
  "क्राइम रिपोर्टर (Crime Reporter)",
  "पॉलिटिकल / स्टेट ब्यूरो (Political Reporter)",
  "स्पेशल कॉरेस्पॉन्डेंट (Special Correspondent)",
  "शिक्षा / व्यापार / कृषि रिपोर्टर (Beat Reporter)",
  "क्षेत्रीय संवाददाता / स्ट्रिंगर (Regional Stringer)",
] as const;

export function isCmsStaffRole(role: AdminRole): boolean {
  return role !== "reporter" && role !== "end_user";
}

/**
 * Centralized RBAC Permission Matrix.
 * IMPORTANT: Client-side permission checks are for UX guidance only.
 * Server-side authorization MUST be enforced on every API route / Server Action
 * once real authentication and database persistence are added in a later phase.
 */
export const ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  super_admin: [
    "dashboard:view",
    "news:view",
    "news:create",
    "news:edit_own",
    "news:edit_any",
    "news:submit",
    "news:review",
    "news:approve",
    "news:reject",
    "news:publish",
    "news:archive",
    "categories:manage",
    "media:view",
    "media:manage",
    "epaper:view",
    "epaper:manage",
    "breaking:manage",
    "users:manage",
    "activity:view",
    "settings:manage",
    "newsroom:view",
    "newsroom:sources",
    "newsroom:fetch",
    "newsroom:generate",
    "newsroom:ai_settings",
    "api_pool:manage",
  ],
  administrator: [
    "dashboard:view",
    "news:view",
    "news:create",
    "news:edit_own",
    "news:edit_any",
    "news:submit",
    "news:review",
    "news:approve",
    "news:reject",
    "news:publish",
    "news:archive",
    "categories:manage",
    "media:view",
    "media:manage",
    "epaper:view",
    "epaper:manage",
    "breaking:manage",
    "users:manage",
    "activity:view",
    "settings:manage",
    "newsroom:view",
    "newsroom:sources",
    "newsroom:fetch",
    "newsroom:generate",
    "newsroom:ai_settings",
  ],
  editor: [
    "dashboard:view",
    "news:view",
    "news:create",
    "news:edit_own",
    "news:edit_any",
    "news:submit",
    "news:review",
    "news:approve",
    "news:reject",
    "news:publish",
    "news:archive",
    "categories:manage",
    "media:view",
    "media:manage",
    "breaking:manage",
    "activity:view",
    "newsroom:view",
    "newsroom:fetch",
    "newsroom:generate",
  ],
  sub_editor: [
    "dashboard:view",
    "news:view",
    "news:create",
    "news:edit_own",
    "news:edit_any",
    "news:submit",
    "news:review",
    "media:view",
    "media:manage",
    "breaking:manage",
    "newsroom:view",
    "newsroom:generate",
  ],
  reporter: [
    "news:view",
    "news:create",
    "news:edit_own",
    "news:submit",
    "media:view",
    "media:manage",
  ],
  content_writer: [
    "dashboard:view",
    "news:view",
    "news:create",
    "news:edit_own",
    "media:view",
    "newsroom:view",
  ],
  epaper_manager: [
    "dashboard:view",
    "epaper:view",
    "epaper:manage",
    "media:view",
    "media:manage",
  ],
  end_user: [],
};

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasAnyPermission(
  role: AdminRole,
  permissions: AdminPermission[],
): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

export function canTransitionArticleStatus(
  role: AdminRole,
  _fromStatus: ArticleWorkflowStatus,
  toStatus: ArticleWorkflowStatus,
): boolean {
  switch (toStatus) {
    case "draft":
      return hasAnyPermission(role, ["news:create", "news:edit_own", "news:edit_any"]);
    case "submitted":
      return hasPermission(role, "news:submit");
    case "in_review":
    case "revision_requested":
      return hasPermission(role, "news:review");
    case "approved":
      return hasPermission(role, "news:approve");
    case "rejected":
      return hasPermission(role, "news:reject");
    case "published":
    case "scheduled":
      return hasPermission(role, "news:publish");
    case "archived":
      return hasPermission(role, "news:archive");
  }
}

export const WORKFLOW_STATUS_LABELS: Record<ArticleWorkflowStatus, string> = {
  draft: "ड्राफ्ट (Draft)",
  submitted: "प्रस्तुत (Submitted)",
  in_review: "समीक्षाधीन (In Review)",
  approved: "अनुमोदित (Approved)",
  scheduled: "शेड्यूल्ड (Scheduled)",
  published: "प्रकाशित (Published)",
  rejected: "अस्वीकृत (Rejected)",
  revision_requested: "संशोधन हेतु लौटाया (Revision)",
  archived: "संग्रहीत (Archived)",
};

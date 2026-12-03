import type { AdminPermission, AdminRole } from "@/types/admin";
import type { ArticleWorkflowStatus } from "@/types/news";

export const ROLE_METADATA: Record<
  AdminRole,
  { label: string; hindiLabel: string; description: string }
> = {
  super_admin: {
    label: "Super Admin",
    hindiLabel: "सुपर एडमिन",
    description: "पूर्ण सिस्टम, उपयोगकर्ता, सेटिंग्स, संपादकीय व ई-पेपर नियंत्रण।",
  },
  administrator: {
    label: "Administrator",
    hindiLabel: "प्रशासक (Admin)",
    description: "उपयोगकर्ता, श्रेणियाँ, सेटिंग्स और समस्त सामग्री प्रबंधन।",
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
    description: "समाचार ड्राफ्ट बनाना, मीडिया प्रीव्यू देखना व अनुमोदन हेतु प्रस्तुत करना।",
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
    "dashboard:view",
    "news:view",
    "news:create",
    "news:edit_own",
    "news:submit",
    "media:view",
    "media:manage",
    "newsroom:view",
    "newsroom:generate",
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

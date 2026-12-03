import { EpaperEditorForm } from "@/components/admin/EpaperEditorForm";

interface AdminEditEpaperPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditEpaperPage({
  params,
}: AdminEditEpaperPageProps) {
  const { id } = await params;
  return <EpaperEditorForm mode="edit" editionId={id} />;
}

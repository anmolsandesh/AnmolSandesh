import { ArticleEditorForm } from "@/components/admin/ArticleEditorForm";

interface AdminEditNewsPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditNewsPage({
  params,
}: AdminEditNewsPageProps) {
  const { id } = await params;
  return <ArticleEditorForm mode="edit" articleId={id} />;
}

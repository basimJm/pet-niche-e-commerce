import { PageEditorScreen } from '../../../../../presentation/screens/ContentScreens';
import { sectionTitle } from '../../../section';

export const generateMetadata = sectionTitle('admin.nav.pages');

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PageEditorScreen slug={slug} />;
}

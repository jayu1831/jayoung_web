import type { Metadata } from 'next';
import BusinessPlanViewer from './BusinessPlanViewer';

export const metadata: Metadata = {
  title: '사업계획서 | 자유로운영혼',
  robots: { index: false, follow: false },
};

export default function BusinessPlanPage() {
  return <BusinessPlanViewer />;
}

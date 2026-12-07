import { useQuery } from '@tanstack/react-query';
import { fetchCampaigns, fetchCatalog } from '@/lib/studio';
import StudioHeader from '@/components/studio/home/StudioHeader';
import CampaignLedger from '@/components/studio/home/CampaignLedger';
import StudioSteps from '@/components/studio/home/StudioSteps';
import ModelBenchList from '@/components/studio/home/ModelBenchList';

export default function AdStudio() {
  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['studio-campaigns'],
    queryFn: fetchCampaigns,
    refetchInterval: (query) =>
      (query.state.data || []).some((row) => ['planning', 'rendering'].includes(row.status)) ? 8000 : false,
  });
  const { data: catalog } = useQuery({ queryKey: ['studio-catalog'], queryFn: fetchCatalog, staleTime: 600000 });
  const sorted = [...campaigns].sort((a, b) => String(b.created_date || '').localeCompare(String(a.created_date || '')));

  return (
    <div className="mx-auto max-w-[120rem] space-y-16 px-1 py-6 md:space-y-24 md:py-10">
      <StudioHeader latest={sorted[0]} />
      <CampaignLedger campaigns={sorted} isLoading={isLoading} />
      <StudioSteps />
      <ModelBenchList images={catalog?.image_models || []} videos={catalog?.video_models || []} />
    </div>
  );
}
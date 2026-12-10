import BoothShareCard from '@/components/BoothShareCard';

export default async function BoothSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BoothShareCard boothId={decodeURIComponent(id)} />;
}

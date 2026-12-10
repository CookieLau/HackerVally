import VenueShell from '@/components/VenueShell';

export default async function VenueEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <VenueShell eventSlug={slug} />;
}

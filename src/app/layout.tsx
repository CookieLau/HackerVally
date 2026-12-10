import type { Metadata } from 'next';
import { LanguageProvider } from '@/lib/i18n';
import { VenueProvider } from '@/lib/venueStore';
import './globals.css';

export const metadata: Metadata = {
  title: 'HackerVally · Supabase Builder Day Singapore',
  description:
    'Interactive 2D pixel expo hall & permanent builder archive for Supabase Builder Day at Lorong AI @ One-North.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090d12] text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <LanguageProvider>
          <VenueProvider>{children}</VenueProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}

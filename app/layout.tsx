import type { ReactNode } from 'react';
import { LanguageProvider } from '../Language';
import { languages } from '../locales';
import { gate } from '../server/auth';
import './style.css';

export const metadata = {
  title: 'CampusPDF',
  description: 'Open, edit and export your PDF field notes.',
  other: { 'page-type': 'software', 'site-kind': 'software' },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, user } = await gate();
  return <html lang={locale} dir={languages[locale].dir} data-type="software">
    <body>
      <LanguageProvider initial={locale} signedIn={!!user}>{children}</LanguageProvider>
    </body>
  </html>;
}

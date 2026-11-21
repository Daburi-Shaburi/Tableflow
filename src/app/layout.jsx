import { Inter, Khand } from 'next/font/google';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
});

const khand = Khand({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-khand',
});

export const metadata = {
  title: 'UNLTD 199 Samgyupsal Korean Grill House',
  description: 'UNLTD 199 restaurant management and tableside ordering system',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${khand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
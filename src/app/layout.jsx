export const metadata = {
  title: 'UNLTD 199 Samgyupsal Korean Grill House',
  description: 'UNLTD 199 restaurant management and tableside ordering system',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

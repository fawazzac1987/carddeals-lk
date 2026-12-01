import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CardDeals LK | Sri Lanka Card Offers',
  description: 'Find bank card promotions across hotels, groceries, restaurants and shopping in Sri Lanka.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

import { GeistSans } from 'geist/font/sans';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import './auth.css';

export const metadata: Metadata = {
  title: 'FlowForge · Workflow automation',
  description:
    'Local development screen for FlowForge, a visual workflow automation platform.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={GeistSans.className}>{children}</body>
    </html>
  );
}

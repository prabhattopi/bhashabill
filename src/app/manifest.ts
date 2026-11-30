import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BhashaBill — Offline-Ready Vernacular Quote & Invoice Studio',
    short_name: 'BhashaBill',
    description:
      'Convert rough Hinglish, Hindi, and regional shop notes into GST-compliant invoices and quotations using on-device Gemini Nano and Cloud Gemini via Firebase AI Logic.',
    start_url: '/',
    display: 'standalone',
    background_color: '#020617',
    theme_color: '#10b981',
    orientation: 'portrait-primary',
    categories: ['business', 'finance', 'productivity'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
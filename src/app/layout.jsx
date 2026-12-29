import './globals.css';

export const metadata = {
  title: 'Homelab Map — Cartographie & Coffre-fort Local',
  description:
    'Application self-hosted de cartographie réseau homelab avec stockage chiffré AES-256-GCM des identifiants.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className="dark">
      <body className="bg-[#0b1120] text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-200">
        {children}
      </body>
    </html>
  );
}

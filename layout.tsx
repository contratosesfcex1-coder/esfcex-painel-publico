import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Painel Público | Contratos ESFCEx", description: "Consulta pública dos contratos administrativos da ESFCEx." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }

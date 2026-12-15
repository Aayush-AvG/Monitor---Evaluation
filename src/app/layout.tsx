
import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";
import "./app.css";

export const metadata: Metadata = {
  title: {
    default: "MEALL — ManagMEALALt & Evaluation Network",
    template: "%s | MEALL",
  },
  description:
    "A unified platform for organizational ManagementLt, monitoring, evaluation, and performance tracking.",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">
        {children}
      </body>
    </html>
  );
}

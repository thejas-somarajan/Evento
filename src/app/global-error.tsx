"use client";

import "./globals.css";
import PageError from "./error";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong | Golden Leaf</title>
        <PageError retry={retry} />
      </body>
    </html>
  );
}

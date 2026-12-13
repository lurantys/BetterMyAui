import Script from "next/script";

export function InlineScript({ html }: { html: string }) {
  return (
    // The Next.js App Router permits beforeInteractive scripts in its root layout.
    // eslint-disable-next-line @next/next/no-before-interactive-script-outside-document
    <Script
      id="theme-initialization"
      strategy="beforeInteractive"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

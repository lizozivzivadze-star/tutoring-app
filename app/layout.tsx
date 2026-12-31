import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getSettings } from "@/lib/settings";
import InstallProvider from "@/components/install-provider";
import InstallBanner from "@/components/install-banner";
import PullToRefresh from "@/components/pull-to-refresh";
import BottomSpace from "@/components/bottom-space";
import SpeedMonitor from "@/components/speed-monitor";
// ერთადერთი thumbnail-ის ფაილი მთელი საიტისთვის: bookmark-ი, ბრაუზერის
// ტაბი, ბმულის პრევიუ (Messenger, WhatsApp...). შეცვლა მხოლოდ აქ.
   const THUMBNAIL = "/icons/thumbnail.png?v=2";

// Title/description are admin-editable (Settings.siteTitle /
// siteDescription, set from /dashboard/admin), so metadata has to be
// generated per-request instead of the static export this started as.
export const dynamic = "force-dynamic";

// "cover": გვერდი iPhone-ის ზედა/ქვედა ზოლების ქვეშაც იხატება, რომ იქ
// იისფერი ზოლი (.safe-top) დავხატოთ საათის/ბატარეის ადგილას — ანდროიდის მსგავსად.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return {
    metadataBase: new URL(
      process.env.NEXTAUTH_URL ?? "https://tvinion.ge",
    ),
    title: settings.siteTitle,
    description: settings.siteDescription,
    openGraph: {
      title: settings.siteTitle,
      description: settings.siteDescription,
      type: "website",
      images: [{ url: THUMBNAIL, width: 512, height: 512 }],
    },
    twitter: {
      card: "summary",
      title: settings.siteTitle,
      description: settings.siteDescription,
      images: [THUMBNAIL],
    },
    appleWebApp: {
      capable: true,
      title: "Tvinion",
      statusBarStyle: "black-translucent",
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ka">
      <head>
        {/* Noto Serif/Sans Georgian: the only two families in the
            product, one for display, one for interface text. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+Georgian:wght@500;700&family=Noto+Sans+Georgian:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/favicon.ico?v=2" sizes="any" />
           <link rel="icon" type="image/png" href={THUMBNAIL} />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/mascot-180.png?v=2" />
        {/* Next 16 მხოლოდ "mobile-web-app-capable"-ს წერს; iPhone-ს splash-ისთვის ეს ძველი თეგი სჭირდება. */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        {/* iPhone-ის splash ეკრანი: ცარიელი თეთრი, რომ გაყინული ტვინიონი არ ჩანდეს — ეგრევე ცოცხალი
            გამოჩნდება (launch.html). თითო ეკრანის ზომას თავისი სურათი სჭირდება. */}
        <link rel="apple-touch-startup-image" media="(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/iphone-640x1136.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/iphone-750x1334.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1242x2208.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1125x2436.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/iphone-828x1792.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1242x2688.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1170x2532.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1284x2778.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1179x2556.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1290x2796.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1206x2622.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1320x2868.png?v=2" />
        <link rel="apple-touch-startup-image" media="(device-width: 420px) and (device-height: 912px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/iphone-1260x2736.png?v=2" />
        <meta name="theme-color" content="#564cbf" />
                <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__bip=e;});",
          }}
        />
      </head>
            <body>
        <InstallProvider>
  <div id="page-shell">
    <InstallBanner />
    {children}
  </div>
</InstallProvider>
<div aria-hidden className="safe-top" />
<PullToRefresh />
<BottomSpace />
<SpeedMonitor />
      </body>
    </html>
  );
}

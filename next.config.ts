import type { NextConfig } from "next";

const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }];

const nextConfig: NextConfig = {
  // ანდროიდი აპის გახსნისას 512-იან icon-ს გაყინულ სურათად აჩვენებს, ამიტომ Android Chrome იმავე
  // მისამართზე manifest-android.json-ს იღებს, სადაც ის ცარიელი თეთრია. დანარჩენი ველები ერთნაირია:
  // manifest.json-ის შეცვლისას manifest-android.json-იც შეცვალეთ.
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/manifest.json",
          has: [{ type: "header", key: "user-agent", value: ".*Android.*Chrome/.*" }],
          missing: [{ type: "header", key: "user-agent", value: ".*SamsungBrowser.*" }],
          destination: "/manifest-android.json",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  // bookmark-ის გაფართოებები საიტის გვერდსა და ხატულებს ბრაუზერიდან
  // კითხულობენ, ამისთვის CORS ნებართვა სჭირდებათ (მხოლოდ საჯარო მისამართებზე).
  async headers() {
    return [
      { source: "/", headers: cors },
      { source: "/favicon.ico", headers: cors },
      { source: "/icons/:path*", headers: cors },
    ];
  },
};

export default nextConfig;
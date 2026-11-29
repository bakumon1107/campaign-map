// ==========================================
// 【最小限版】lib/metadata.ts - 必要最低限の機能のみ
// ==========================================

import type { Metadata } from "next";
import { Noto_Sans_JP } from "next/font/google";
import { siteConfig } from "@/config/site";

export const defaultUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

// ==========================================
// 基本設定
// ==========================================

export const config = {
  // サイト名・説明は環境変数で差し替える（src/config/site.ts 参照）
  title: siteConfig.name,
  description: siteConfig.description,
  defaultImage: "/img/ogp-default.png?v=20250714",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
    ],
    apple: "/apple-icon.png",
  },
};

// font-family設定
export const notoSansJP = Noto_Sans_JP({
  subsets: ["latin"],
  variable: "--font-noto-sans-jp",
  display: "swap",
  weight: ["400", "500", "700"],
});

// ==========================================
// URL検証（Supabase Storage対応）
// ==========================================

// URLが有効な画像URLかどうかを検証する関数
export function isValidImageUrl(_url: string): boolean {
  //TODO: URL検証を追加
  return true;
}

// 画像URLをサニタイズする関数
export function sanitizeImageUrl(url: string): string | null {
  if (!isValidImageUrl(url)) {
    return null;
  }

  try {
    return new URL(url).toString();
  } catch {
    return null;
  }
}

// ==========================================
// メタデータ生成
// ==========================================

// デフォルトメタデータ
// overrides には管理画面で設定したサイト名・説明を渡す（未指定なら環境変数の値）
export function createDefaultMetadata(
  overrides: { title?: string; description?: string } = {},
): Metadata {
  const title = overrides.title || config.title;
  const description = overrides.description || config.description;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [`${defaultUrl}${config.defaultImage}`],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${defaultUrl}${config.defaultImage}`],
    },
    icons: config.icons,
    other: {
      "font-family": notoSansJP.style.fontFamily,
    },
  };
}

// ==========================================
// Next.js generateMetadata関数
// ==========================================

export async function generateRootMetadata(
  overrides: { title?: string; description?: string } = {},
): Promise<Metadata> {
  return createDefaultMetadata(overrides);
}

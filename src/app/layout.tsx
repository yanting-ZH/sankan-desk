import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "三刊分发编辑室 | AI 多渠道内容中台",
  description:
    "热点内容发现、扣子工作流生成、多渠道编辑审阅，以及 MiniMax 图片与短视频生成。",
  applicationName: "三刊分发编辑室",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f2ede3",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

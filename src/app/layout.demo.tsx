import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "在线演示 | 三刊分发编辑室",
  description:
    "三刊分发编辑室的静态交互演示：浏览三平台内容变体、审核清单、配图与整片分镜示例。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f2ede3",
};

export default function DemoLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

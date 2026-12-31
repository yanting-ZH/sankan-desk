import type { ReactNode } from 'react'
export const metadata = { title: '热点营销助手', description: '热点选品与多渠道内容工作台' }
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}

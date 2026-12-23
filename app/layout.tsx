import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '会议室预订台',
  description: '按日期与会议室查看、创建并取消预订',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}

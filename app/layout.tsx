import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Disk Portal Physics Simulation',
  description: '2D physics simulation with falling disks, collisions, and portals',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 0, overflow: 'hidden' }}>{children}</body>
    </html>
  )
}

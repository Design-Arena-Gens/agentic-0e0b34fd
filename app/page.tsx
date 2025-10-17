'use client'

import { useEffect, useRef, useState } from 'react'

interface Vector2 {
  x: number
  y: number
}

interface Disk {
  id: number
  pos: Vector2
  vel: Vector2
  radius: number
  color: string
}

interface Portal {
  id: number
  pos: Vector2
  width: number
  height: number
  rotation: number
  color: string
  linkedPortalId: number
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const disksRef = useRef<Disk[]>([])
  const portalsRef = useRef<Portal[]>([])
  const animationFrameRef = useRef<number>()
  const [isPaused, setIsPaused] = useState(false)

  const GRAVITY = 0.3
  const RESTITUTION = 0.8
  const FRICTION = 0.99

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = window.innerWidth
    canvas.height = window.innerHeight

    // Initialize portals
    portalsRef.current = [
      {
        id: 0,
        pos: { x: 200, y: 300 },
        width: 80,
        height: 120,
        rotation: 0,
        color: '#00ffff',
        linkedPortalId: 1
      },
      {
        id: 1,
        pos: { x: canvas.width - 200, y: 400 },
        width: 80,
        height: 120,
        rotation: Math.PI / 4,
        color: '#ff00ff',
        linkedPortalId: 0
      }
    ]

    // Initialize disks
    for (let i = 0; i < 5; i++) {
      disksRef.current.push({
        id: i,
        pos: { x: Math.random() * canvas.width, y: Math.random() * 100 },
        vel: { x: (Math.random() - 0.5) * 2, y: 0 },
        radius: 20 + Math.random() * 15,
        color: `hsl(${Math.random() * 360}, 70%, 60%)`
      })
    }

    const getPortalTransform = (portal: Portal) => {
      const cos = Math.cos(portal.rotation)
      const sin = Math.sin(portal.rotation)
      return { cos, sin }
    }

    const worldToPortalLocal = (worldPos: Vector2, portal: Portal) => {
      const dx = worldPos.x - portal.pos.x
      const dy = worldPos.y - portal.pos.y
      const { cos, sin } = getPortalTransform(portal)
      return {
        x: dx * cos + dy * sin,
        y: -dx * sin + dy * cos
      }
    }

    const portalLocalToWorld = (localPos: Vector2, portal: Portal) => {
      const { cos, sin } = getPortalTransform(portal)
      return {
        x: portal.pos.x + localPos.x * cos - localPos.y * sin,
        y: portal.pos.y + localPos.x * sin + localPos.y * cos
      }
    }

    const isPointInPortal = (point: Vector2, portal: Portal): boolean => {
      const local = worldToPortalLocal(point, portal)
      return Math.abs(local.x) <= portal.width / 2 && Math.abs(local.y) <= portal.height / 2
    }

    const teleportThroughPortal = (disk: Disk, fromPortal: Portal, toPortal: Portal) => {
      const localPos = worldToPortalLocal(disk.pos, fromPortal)
      const localVel = {
        x: disk.vel.x * Math.cos(fromPortal.rotation) + disk.vel.y * Math.sin(fromPortal.rotation),
        y: -disk.vel.x * Math.sin(fromPortal.rotation) + disk.vel.y * Math.cos(fromPortal.rotation)
      }

      const rotationDiff = toPortal.rotation - fromPortal.rotation + Math.PI
      const cos = Math.cos(rotationDiff)
      const sin = Math.sin(rotationDiff)

      const newLocalPos = { x: -localPos.x, y: localPos.y }
      const newLocalVel = {
        x: localVel.x * cos - localVel.y * sin,
        y: localVel.x * sin + localVel.y * cos
      }

      disk.pos = portalLocalToWorld(newLocalPos, toPortal)

      const toTransform = getPortalTransform(toPortal)
      disk.vel = {
        x: newLocalVel.x * toTransform.cos - newLocalVel.y * toTransform.sin,
        y: newLocalVel.x * toTransform.sin + newLocalVel.y * toTransform.cos
      }
    }

    const handleDiskCollision = (d1: Disk, d2: Disk) => {
      const dx = d2.pos.x - d1.pos.x
      const dy = d2.pos.y - d1.pos.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist < d1.radius + d2.radius && dist > 0) {
        const nx = dx / dist
        const ny = dy / dist

        const overlap = (d1.radius + d2.radius - dist) / 2
        d1.pos.x -= nx * overlap
        d1.pos.y -= ny * overlap
        d2.pos.x += nx * overlap
        d2.pos.y += ny * overlap

        const dvx = d2.vel.x - d1.vel.x
        const dvy = d2.vel.y - d1.vel.y
        const dvn = dvx * nx + dvy * ny

        if (dvn < 0) {
          const impulse = 2 * dvn / 2
          d1.vel.x += impulse * nx * RESTITUTION
          d1.vel.y += impulse * ny * RESTITUTION
          d2.vel.x -= impulse * nx * RESTITUTION
          d2.vel.y -= impulse * ny * RESTITUTION
        }
      }
    }

    const drawDisk = (ctx: CanvasRenderingContext2D, disk: Disk) => {
      ctx.fillStyle = disk.color
      ctx.beginPath()
      ctx.arc(disk.pos.x, disk.pos.y, disk.radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#000'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    const drawClippedDisk = (
      ctx: CanvasRenderingContext2D,
      disk: Disk,
      portal: Portal,
      linkedPortal: Portal,
      side: 'entry' | 'exit'
    ) => {
      ctx.save()

      if (side === 'entry') {
        ctx.translate(portal.pos.x, portal.pos.y)
        ctx.rotate(portal.rotation)
        ctx.beginPath()
        ctx.rect(-portal.width / 2, -portal.height / 2, portal.width, portal.height)
        ctx.clip()
        ctx.rotate(-portal.rotation)
        ctx.translate(-portal.pos.x, -portal.pos.y)
        drawDisk(ctx, disk)
      } else {
        const localPos = worldToPortalLocal(disk.pos, portal)
        const rotationDiff = linkedPortal.rotation - portal.rotation + Math.PI

        const newLocalPos = { x: -localPos.x, y: localPos.y }
        const exitWorldPos = portalLocalToWorld(newLocalPos, linkedPortal)

        ctx.translate(linkedPortal.pos.x, linkedPortal.pos.y)
        ctx.rotate(linkedPortal.rotation)
        ctx.beginPath()
        ctx.rect(-linkedPortal.width / 2, -linkedPortal.height / 2, linkedPortal.width, linkedPortal.height)
        ctx.clip()
        ctx.rotate(-linkedPortal.rotation)
        ctx.translate(-linkedPortal.pos.x, -linkedPortal.pos.y)

        const mirroredDisk = {
          ...disk,
          pos: exitWorldPos
        }
        drawDisk(ctx, mirroredDisk)
      }

      ctx.restore()
    }

    const drawPortal = (ctx: CanvasRenderingContext2D, portal: Portal) => {
      ctx.save()
      ctx.translate(portal.pos.x, portal.pos.y)
      ctx.rotate(portal.rotation)

      // Portal fill
      ctx.fillStyle = portal.color + '40'
      ctx.fillRect(-portal.width / 2, -portal.height / 2, portal.width, portal.height)

      // Portal border
      ctx.strokeStyle = portal.color
      ctx.lineWidth = 4
      ctx.strokeRect(-portal.width / 2, -portal.height / 2, portal.width, portal.height)

      ctx.restore()
    }

    const update = () => {
      if (!canvas || !ctx || isPaused) {
        animationFrameRef.current = requestAnimationFrame(update)
        return
      }

      ctx.fillStyle = '#1a1a2e'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      // Update disks
      disksRef.current.forEach(disk => {
        disk.vel.y += GRAVITY
        disk.vel.x *= FRICTION
        disk.vel.y *= FRICTION

        disk.pos.x += disk.vel.x
        disk.pos.y += disk.vel.y

        // Wall collisions
        if (disk.pos.x - disk.radius < 0) {
          disk.pos.x = disk.radius
          disk.vel.x *= -RESTITUTION
        }
        if (disk.pos.x + disk.radius > canvas.width) {
          disk.pos.x = canvas.width - disk.radius
          disk.vel.x *= -RESTITUTION
        }
        if (disk.pos.y + disk.radius > canvas.height) {
          disk.pos.y = canvas.height - disk.radius
          disk.vel.y *= -RESTITUTION
          disk.vel.x *= 0.95
        }
        if (disk.pos.y - disk.radius < 0) {
          disk.pos.y = disk.radius
          disk.vel.y *= -RESTITUTION
        }
      })

      // Disk-disk collisions
      for (let i = 0; i < disksRef.current.length; i++) {
        for (let j = i + 1; j < disksRef.current.length; j++) {
          handleDiskCollision(disksRef.current[i], disksRef.current[j])
        }
      }

      // Portal interactions
      disksRef.current.forEach(disk => {
        portalsRef.current.forEach(portal => {
          const linkedPortal = portalsRef.current.find(p => p.id === portal.linkedPortalId)
          if (!linkedPortal) return

          const diskCenter = isPointInPortal(disk.pos, portal)
          const localPos = worldToPortalLocal(disk.pos, portal)

          // Check if disk should teleport (center crosses portal plane)
          if (diskCenter && Math.abs(localPos.x) < 5) {
            const prevPos = { x: disk.pos.x - disk.vel.x, y: disk.pos.y - disk.vel.y }
            const prevLocal = worldToPortalLocal(prevPos, portal)

            if (Math.sign(prevLocal.x) !== Math.sign(localPos.x)) {
              teleportThroughPortal(disk, portal, linkedPortal)
            }
          }
        })
      })

      // Draw portals
      portalsRef.current.forEach(portal => {
        drawPortal(ctx, portal)
      })

      // Draw disks with portal clipping
      disksRef.current.forEach(disk => {
        let drawnNormally = true

        portalsRef.current.forEach(portal => {
          const linkedPortal = portalsRef.current.find(p => p.id === portal.linkedPortalId)
          if (!linkedPortal) return

          const localPos = worldToPortalLocal(disk.pos, portal)
          const distToPortalPlane = Math.abs(localPos.x)

          if (distToPortalPlane < disk.radius && Math.abs(localPos.y) < portal.height / 2 + disk.radius) {
            drawnNormally = false
            drawClippedDisk(ctx, disk, portal, linkedPortal, 'entry')
            drawClippedDisk(ctx, disk, portal, linkedPortal, 'exit')
          }
        })

        if (drawnNormally) {
          drawDisk(ctx, disk)
        }
      })

      // UI
      ctx.fillStyle = '#fff'
      ctx.font = '16px monospace'
      ctx.fillText('Click to add disks | Space to pause | R to reset', 10, 20)
      ctx.fillText(`Disks: ${disksRef.current.length}`, 10, 40)

      animationFrameRef.current = requestAnimationFrame(update)
    }

    const handleClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top

      disksRef.current.push({
        id: Date.now(),
        pos: { x, y },
        vel: { x: (Math.random() - 0.5) * 4, y: 0 },
        radius: 20 + Math.random() * 15,
        color: `hsl(${Math.random() * 360}, 70%, 60%)`
      })
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsPaused(p => !p)
      } else if (e.code === 'KeyR') {
        disksRef.current = []
        for (let i = 0; i < 5; i++) {
          disksRef.current.push({
            id: i,
            pos: { x: Math.random() * canvas.width, y: Math.random() * 100 },
            vel: { x: (Math.random() - 0.5) * 2, y: 0 },
            radius: 20 + Math.random() * 15,
            color: `hsl(${Math.random() * 360}, 70%, 60%)`
          })
        }
      }
    }

    canvas.addEventListener('click', handleClick)
    window.addEventListener('keydown', handleKeyDown)

    animationFrameRef.current = requestAnimationFrame(update)

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      canvas.removeEventListener('click', handleClick)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isPaused])

  return (
    <canvas
      ref={canvasRef}
      style={{ display: 'block', background: '#1a1a2e' }}
    />
  )
}

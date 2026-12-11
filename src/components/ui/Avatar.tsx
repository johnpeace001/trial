import { useEffect, useState } from 'react'
import { User } from 'lucide-react'
import { readCachedLaunchPhoto } from '@/lib/idb'

interface AvatarProps {
  src: string | null
  name: string
  size?: number
  ownerId?: string | null
  className?: string
  ring?: boolean
}

/**
 * Portrait avatar. If the user has saved a photograph privately, the
 * IndexedDB cache is preferred so rendering is instant and offline-safe.
 */
export function Avatar({
  src,
  name,
  size = 44,
  ownerId = null,
  className = '',
  ring = true,
}: AvatarProps) {
  const [resolved, setResolved] = useState<string | null>(src)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setResolved(src)
    setFailed(false)
    if (!src || !ownerId) return
    let revoked: string | null = null
    let cancelled = false
    void readCachedLaunchPhoto(ownerId).then((cached) => {
      if (cancelled || !cached) return
      revoked = cached.url
      setResolved(cached.url)
    })
    return () => {
      cancelled = true
      if (revoked) URL.revokeObjectURL(revoked)
    }
  }, [src, ownerId])

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-sage-mist to-sand-light ${
        ring ? 'ring-1 ring-botanical/10 ring-offset-2 ring-offset-cream' : ''
      } ${className}`}
      style={{ width: size, height: size }}
      aria-label={name}
    >
      {resolved && !failed ? (
        <img
          src={resolved}
          alt=""
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
          draggable={false}
        />
      ) : initials && !failed ? (
        <span
          className="font-display text-botanical"
          style={{ fontSize: size * 0.4, letterSpacing: '0.02em' }}
        >
          {initials}
        </span>
      ) : (
        <User size={size * 0.4} className="text-botanical/60" />
      )}
    </div>
  )
}

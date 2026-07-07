import { useLottie } from 'lottie-react'
import { useEffect, useState } from 'react'

function HeroLottieLoaded({ animationData }: { animationData: object }) {
  const { View } = useLottie(
    {
      animationData,
      loop: 2,
      autoplay: true,
    },
    { width: '100%', height: '100%' },
  )

  return <span className="hero-lottie__player">{View}</span>
}

/**
 * Decorative Lottie loaded from /public/film.json (swap JSON anytime).
 */
export function HeroLottie({ className }: { className?: string }) {
  const [animationData, setAnimationData] = useState<object | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetch('/film.json')
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) {
          setAnimationData(data)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAnimationData(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!animationData) {
    return null
  }

  return (
    <span className={className ?? ''} aria-hidden>
      <HeroLottieLoaded animationData={animationData} />
    </span>
  )
}

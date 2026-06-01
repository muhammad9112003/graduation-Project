import { useLottie } from 'lottie-react'
import { useEffect, useState } from 'react'

function HeroLottieLoaded({ animationData }: { animationData: object }) {
  const { View } = useLottie(
    {
      animationData,
      loop: true,
      autoplay: true,
    },
    { width: '100%', height: '100%' },
  )

  return <div className="hero-lottie__player">{View}</div>
}

/**
 * Decorative Lottie loaded from /public/lottie (swap JSON anytime).
 */
export function HeroLottie() {
  const [animationData, setAnimationData] = useState<object | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetch('/lottie/sparkles.json')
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
    <div className="hero-lottie" aria-hidden>
      <HeroLottieLoaded animationData={animationData} />
    </div>
  )
}

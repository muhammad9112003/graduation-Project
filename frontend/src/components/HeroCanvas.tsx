import { Canvas, useFrame } from '@react-three/fiber'
import { Float, MeshDistortMaterial, Sparkles } from '@react-three/drei'
import { useRef } from 'react'
import type { Mesh } from 'three'

function AuroraCore() {
  const mesh = useRef<Mesh>(null)

  useFrame((state) => {
    if (!mesh.current) {
      return
    }
    const t = state.clock.elapsedTime
    mesh.current.rotation.x = t * 0.12
    mesh.current.rotation.y = t * 0.18
  })

  return (
    <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.35}>
      <mesh ref={mesh} scale={1.05}>
        <icosahedronGeometry args={[1.05, 2]} />
        <MeshDistortMaterial
          color="#c9f6ff"
          emissive="#6b8bff"
          emissiveIntensity={0.35}
          roughness={0.18}
          metalness={0.55}
          distort={0.32}
          speed={1.8}
        />
      </mesh>
    </Float>
  )
}

export function HeroCanvas() {
  return (
    <div className="hero-canvas" aria-hidden>
      <Canvas
        camera={{ position: [0, 0, 5.6], fov: 46 }}
        dpr={[1, 1.75]}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[6, 8, 6]} intensity={1.05} color="#eaf6ff" />
        <pointLight position={[-6, -2, 4]} intensity={0.55} color="#b794f4" />
        <Sparkles count={160} scale={10} size={2.2} speed={0.25} opacity={0.55} color="#8ef6ff" />
        <AuroraCore />
      </Canvas>
    </div>
  )
}

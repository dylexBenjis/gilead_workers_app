'use client'

import { useEffect, useState } from 'react'
import { GileadLogo } from './gilead-logo'

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'in' | 'hold' | 'out'>('in')

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('hold'), 400)
    const t2 = setTimeout(() => setPhase('out'), 2200)
    const t3 = setTimeout(() => onDone(), 2700)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
    }
  }, [onDone])

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center"
      style={{
        background: 'linear-gradient(160deg, #0d2a20 0%, #0d1b2a 55%, #071220 100%)',
        opacity: phase === 'out' ? 0 : 1,
        transform: phase === 'out' ? 'scale(1.04)' : 'scale(1)',
        transition: phase === 'out' ? 'opacity 0.5s ease, transform 0.5s ease' : 'none',
        pointerEvents: phase === 'out' ? 'none' : 'auto',
      }}
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div
          className="h-64 w-64 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(0,200,150,0.12) 0%, transparent 70%)',
            opacity: phase === 'in' ? 0 : 1,
            transition: 'opacity 0.8s ease',
          }}
        />
      </div>

      <div
        className="flex flex-col items-center gap-5"
        style={{
          opacity: phase === 'in' ? 0 : 1,
          transform: phase === 'in' ? 'translateY(16px)' : 'translateY(0)',
          transition: 'opacity 0.6s ease, transform 0.6s ease',
        }}
      >
        <GileadLogo size={150} light />
      </div>

      <p
        className="absolute bottom-32 text-xs font-medium uppercase tracking-widest"
        style={{
          color: 'rgba(255,255,255,0.35)',
          opacity: phase === 'hold' ? 1 : 0,
          transition: 'opacity 0.6s ease 0.4s',
        }}
      >
        Flexible staffing. Quality care.
      </p>

      <div
        className="absolute bottom-20 left-12 right-12 h-[2px] overflow-hidden rounded-full"
        style={{ background: 'rgba(255,255,255,0.1)' }}
      >
        <div
          className="h-full rounded-full"
          style={{
            background: '#00c896',
            width: phase === 'in' ? '0%' : phase === 'hold' ? '85%' : '100%',
            transition: phase === 'hold' ? 'width 1.6s cubic-bezier(0.25,1,0.5,1)' : 'width 0.3s ease',
          }}
        />
      </div>
    </div>
  )
}

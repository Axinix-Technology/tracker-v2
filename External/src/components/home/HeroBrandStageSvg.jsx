import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * HeroBrandStageSvg
 * Helix Lock 3-layer 3D ribbon assembly using standalone SVG assets,
 * framed by Kinetic Flux Rings (dual oppositely tilted 3D orbital rings).
 * Waits for `ready` (splash completion) before revealing.
 */
export function HeroBrandStageSvg({ ready = true }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div
      className="relative w-72 h-52 sm:w-80 sm:h-56 lg:w-96 lg:h-64 mx-auto flex items-center justify-center"
      style={{ perspective: '950px', transformStyle: 'preserve-3d' }}
    >
      {/* Subtle blue/cyan radial focus glow behind the emblem */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -m-6 rounded-full pointer-events-none bg-[radial-gradient(circle,rgba(28,199,244,0.20)_0%,rgba(14,119,198,0.09)_46%,transparent_72%)] blur-2xl"
      />

      {/* Lock-in glow pulse when the 3 SVG ribbons unite */}
      {!shouldReduceMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.65 }}
          animate={
            ready
              ? { opacity: [0, 0.9, 0.2], scale: [0.65, 1.22, 1] }
              : { opacity: 0, scale: 0.65 }
          }
          transition={{ duration: 1.15, delay: 0.34, ease: 'easeOut', times: [0, 0.45, 1] }}
          className="absolute inset-0 -m-5 rounded-full pointer-events-none bg-[radial-gradient(circle,rgba(28,199,244,0.36)_0%,rgba(14,119,198,0.16)_44%,rgba(229,195,120,0.08)_62%,transparent_74%)] blur-2xl"
        />
      )}

      {/* Kinetic Flux Rings: outer boundary + dual oppositely tilted 3D orbits */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none flex items-center justify-center"
        style={{ perspective: '950px', transformStyle: 'preserve-3d' }}
      >
        <svg viewBox="0 0 400 260" fill="none" className="w-full h-full">
          <motion.circle
            cx="200"
            cy="130"
            r="118"
            stroke="#1CC7F4"
            strokeWidth="1.25"
            strokeOpacity={0.48}
            transform="rotate(-90 200 130)"
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.9 }}
            animate={ready ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.8, delay: 0.72, ease: [0.22, 1, 0.36, 1] }
            }
          />
        </svg>

        {/* Flux Ring A (Cyan) */}
        <motion.div
          initial={
            shouldReduceMotion
              ? { opacity: 1, rotateX: 68, rotateY: 22, scale: 1 }
              : { opacity: 0, rotateX: 78, rotateY: 44, scale: 0.68 }
          }
          animate={
            ready
              ? { opacity: 1, rotateX: 68, rotateY: 22, scale: 1 }
              : { opacity: 0, rotateX: 78, rotateY: 44, scale: 0.68 }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { duration: 0.9, delay: 0.72, ease: [0.22, 1, 0.36, 1] }
          }
          className="absolute w-64 h-64 sm:w-72 sm:h-72 lg:w-80 lg:h-80 rounded-full border-[1.5px] border-[#1CC7F4]/75 shadow-[0_0_24px_rgba(28,199,244,0.28)]"
        >
          <div className="absolute inset-0 rotate-45 pointer-events-none">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#1CC7F4] ring-2 ring-[#1CC7F4]/35 shadow-[0_0_12px_#1CC7F4]" />
          </div>
        </motion.div>

        {/* Flux Ring B (Gold) */}
        <motion.div
          initial={
            shouldReduceMotion
              ? { opacity: 1, rotateX: 68, rotateY: -22, scale: 1 }
              : { opacity: 0, rotateX: 78, rotateY: -44, scale: 0.68 }
          }
          animate={
            ready
              ? { opacity: 1, rotateX: 68, rotateY: -22, scale: 1 }
              : { opacity: 0, rotateX: 78, rotateY: -44, scale: 0.68 }
          }
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { duration: 0.9, delay: 0.82, ease: [0.22, 1, 0.36, 1] }
          }
          className="absolute w-64 h-64 sm:w-72 sm:h-72 lg:w-80 lg:h-80 rounded-full border-[1.5px] border-[#E5C378]/75 shadow-[0_0_24px_rgba(229,195,120,0.26)]"
        >
          <div className="absolute inset-0 rotate-45 pointer-events-none">
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#E5C378] ring-2 ring-[#E5C378]/35 shadow-[0_0_12px_#E5C378]" />
          </div>
        </motion.div>
      </div>

      {/* Helix Lock 3-Layer 3D Ribbon Assembly */}
      <motion.div
        initial={shouldReduceMotion ? false : { rotateY: 14, rotateX: -8, scale: 0.95 }}
        animate={ready ? { rotateY: 0, rotateX: 0, scale: 1 } : { rotateY: 14, rotateX: -8, scale: 0.95 }}
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : { duration: 0.95, delay: 0.35, ease: [0.22, 1, 0.36, 1] }
        }
        className="relative z-10 w-40 sm:w-44 lg:w-48"
      >
        {shouldReduceMotion ? (
          <img
            src="/axinix-emblem.svg"
            alt="AXINIX Technologies Emblem"
            width={860}
            height={620}
            fetchPriority="high"
            loading="eager"
            decoding="sync"
            className="w-full h-auto object-contain"
          />
        ) : (
          <div className="relative w-full">
            {/* Layer 1: Navy A Leg */}
            <motion.img
              src="/axinix-emblem-navy-leg.svg"
              alt=""
              aria-hidden="true"
              width={860}
              height={620}
              fetchPriority="high"
              loading="eager"
              decoding="sync"
              initial={{ opacity: 0, x: -26, y: 24, z: -60, rotateY: -36, rotateZ: -16, scale: 0.86 }}
              animate={
                ready
                  ? {
                      opacity: [0, 1, 1, 0],
                      x: [-26, 0, 0, 0],
                      y: [24, 0, 0, 0],
                      z: [-60, 0, 0, 0],
                      rotateY: [-36, 3, 0, 0],
                      rotateZ: [-16, 1, 0, 0],
                      scale: [0.86, 1.02, 1, 1],
                    }
                  : { opacity: 0, x: -26, y: 24, z: -60, rotateY: -36, rotateZ: -16, scale: 0.86 }
              }
              transition={{
                duration: 1.05,
                delay: 0.08,
                ease: [0.22, 1, 0.36, 1],
                times: [0, 0.65, 0.85, 1],
              }}
              style={{ transformOrigin: '35% 60%' }}
              className="w-full h-auto object-contain"
            />

            {/* Layer 2: Cyan Apex Arch */}
            <motion.img
              src="/axinix-emblem-cyan-arch.svg"
              alt=""
              aria-hidden="true"
              width={860}
              height={620}
              loading="eager"
              decoding="sync"
              initial={{ opacity: 0, x: -10, y: -22, z: 60, rotateX: -30, rotateZ: -10, scale: 0.86 }}
              animate={
                ready
                  ? {
                      opacity: [0, 1, 1, 0],
                      x: [-10, 0, 0, 0],
                      y: [-22, 0, 0, 0],
                      z: [60, 0, 0, 0],
                      rotateX: [-30, 2, 0, 0],
                      rotateZ: [-10, 1, 0, 0],
                      scale: [0.86, 1.02, 1, 1],
                    }
                  : { opacity: 0, x: -10, y: -22, z: 60, rotateX: -30, rotateZ: -10, scale: 0.86 }
              }
              transition={{
                duration: 0.95,
                delay: 0.18,
                ease: [0.22, 1, 0.36, 1],
                times: [0, 0.65, 0.85, 1],
              }}
              style={{ transformOrigin: '45% 25%' }}
              className="absolute inset-0 w-full h-auto object-contain"
            />

            {/* Layer 3: Teal X Ribbon (counter-rotates into lock) */}
            <motion.img
              src="/axinix-emblem-teal-x.svg"
              alt=""
              aria-hidden="true"
              width={860}
              height={620}
              loading="eager"
              decoding="sync"
              initial={{ opacity: 0, x: 34, y: -14, z: 70, rotateY: 38, rotateZ: 16, scale: 0.86 }}
              animate={
                ready
                  ? {
                      opacity: [0, 1, 1, 0],
                      x: [34, 0, 0, 0],
                      y: [-14, 0, 0, 0],
                      z: [70, 0, 0, 0],
                      rotateY: [38, -3, 0, 0],
                      rotateZ: [16, -1, 0, 0],
                      scale: [0.86, 1.02, 1, 1],
                    }
                  : { opacity: 0, x: 34, y: -14, z: 70, rotateY: 38, rotateZ: 16, scale: 0.86 }
              }
              transition={{
                duration: 0.9,
                delay: 0.26,
                ease: [0.22, 1, 0.36, 1],
                times: [0, 0.65, 0.85, 1],
              }}
              style={{ transformOrigin: '65% 50%' }}
              className="absolute inset-0 w-full h-auto object-contain"
            />

            {/* Crisp unified SVG emblem fades in as the 3 ribbons lock */}
            <motion.img
              src="/axinix-emblem.svg"
              alt="AXINIX Technologies Emblem"
              width={860}
              height={620}
              loading="eager"
              decoding="sync"
              initial={{ opacity: 0 }}
              animate={ready ? { opacity: 1 } : { opacity: 0 }}
              transition={{ duration: 0.2, delay: 0.92, ease: 'easeOut' }}
              className="absolute inset-0 w-full h-auto object-contain"
            />

            {/* Single cyan-gold specular sheen masked strictly to the SVG silhouette */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none overflow-hidden"
              style={{
                maskImage: "url('/axinix-emblem.svg')",
                WebkitMaskImage: "url('/axinix-emblem.svg')",
                maskSize: 'contain',
                WebkitMaskSize: 'contain',
                maskRepeat: 'no-repeat',
                WebkitMaskRepeat: 'no-repeat',
                maskPosition: 'center',
                WebkitMaskPosition: 'center',
              }}
            >
              <motion.div
                initial={{ x: '-140%', opacity: 0 }}
                animate={
                  ready
                    ? { x: ['-140%', '140%'], opacity: [0, 0.95, 0] }
                    : { x: '-140%', opacity: 0 }
                }
                transition={{
                  duration: 0.7,
                  delay: 0.92,
                  ease: 'easeOut',
                  times: [0, 0.45, 1],
                }}
                className="w-full h-full will-change-transform mix-blend-screen"
                style={{
                  background:
                    'linear-gradient(110deg, transparent 22%, rgba(28,199,244,0.5) 50%, rgba(229,195,120,0.3) 60%, transparent 80%)',
                }}
              />
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}

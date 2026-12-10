import React, { useRef, useState, useEffect } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { ScatteredToolsGroup } from './operational-svg/ScatteredToolsGroup';
import { AxinixHubGroup } from './operational-svg/AxinixHubGroup';
import { ConnectedBranchesGroup } from './operational-svg/ConnectedBranchesGroup';
import { WorkflowSequenceGroup } from './operational-svg/WorkflowSequenceGroup';

/**
 * Operational Difference Section (FullScreenFlowSection)
 * Renders only the active breakpoint SVG (preventing duplicate DOM IDs and
 * duplicate background timers) with `once: true` viewport reveal.
 */
export function FullScreenFlowSection() {
  const sectionRef = useRef(null);
  const shouldReduceMotion = useReducedMotion();
  const isInView = useInView(sectionRef, { amount: 0.15, once: true });
  const active = shouldReduceMotion || isInView;

  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="flow-stage-heading"
      className="w-full min-h-[75dvh] bg-background text-foreground flex flex-col justify-center py-10 lg:py-12 overflow-hidden transition-colors"
    >
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
        animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full px-[4vw] space-y-6"
      >
        <div className="text-center max-w-xl mx-auto space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted">
            The Operational Difference
          </p>
          <h2
            id="flow-stage-heading"
            className="font-serif font-bold text-xl sm:text-3xl text-foreground tracking-[-0.02em] leading-[1.1]"
          >
            From Scattered Tools to One Shared System.
          </h2>
        </div>

        {isDesktop ? (
          <div className="w-full max-w-[960px] mx-auto">
            <svg
              viewBox="0 0 1140 510"
              fill="none"
              role="img"
              aria-label="Visual transformation from scattered spreadsheets, files, email, chat, and calendar into the central Axinix hub and connected Teams, Approvals, Clients, and Accounts destinations, followed by an illustrative Create, Review and Approve, Get It Done, Keep Records workflow"
              className="w-full h-auto"
            >
              <title>From scattered tools to one shared system</title>
              <desc>
                Disconnected tools on the left converge into the central Axinix hub, which branches out to Teams, Approvals, Clients, and Accounts, with an illustrative four-stage workflow below.
              </desc>

              <g id="desktop-converging-connections">
                <motion.path
                  d="M 420 148 C 460 162, 480 176, 510 182"
                  stroke="#0E77C6"
                  strokeWidth="1.75"
                  initial={shouldReduceMotion ? false : { pathLength: 0 }}
                  animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                  transition={{ duration: 0.6, delay: 0.2 }}
                />
                <motion.path
                  d="M 414 188 L 510 188"
                  stroke="#0E77C6"
                  strokeWidth="1.75"
                  initial={shouldReduceMotion ? false : { pathLength: 0 }}
                  animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                  transition={{ duration: 0.6, delay: 0.25 }}
                />
                <motion.path
                  d="M 420 218 C 460 206, 480 198, 510 194"
                  stroke="#0E77C6"
                  strokeWidth="1.75"
                  initial={shouldReduceMotion ? false : { pathLength: 0 }}
                  animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                  transition={{ duration: 0.6, delay: 0.3 }}
                />
              </g>

              <ScatteredToolsGroup variant="desktop" active={active} reduceMotion={shouldReduceMotion} />
              <AxinixHubGroup variant="desktop" cx={560} cy={188} active={active} reduceMotion={shouldReduceMotion} />
              <ConnectedBranchesGroup variant="desktop" active={active} reduceMotion={shouldReduceMotion} />
              <WorkflowSequenceGroup variant="desktop" active={active} reduceMotion={shouldReduceMotion} />
            </svg>
          </div>
        ) : (
          <div className="w-full max-w-[460px] mx-auto">
            <svg
              viewBox="0 0 424 780"
              fill="none"
              role="img"
              aria-label="Vertical view of scattered tools converging into the Axinix hub and branching to Teams, Approvals, Clients, and Accounts, with an illustrative four-stage workflow below"
              className="w-full h-auto"
            >
              <title>From scattered tools to one shared system</title>
              <desc>
                Disconnected tools at the top converge into the Axinix hub, which branches to Teams, Approvals, Clients, and Accounts, followed by an illustrative workflow.
              </desc>

              <g id="mobile-converging-connections">
                <motion.path
                  d="M 178 214 C 190 218, 198 222, 202 224"
                  stroke="#0E77C6"
                  strokeWidth="1.75"
                  initial={shouldReduceMotion ? false : { pathLength: 0 }}
                  animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                  transition={{ duration: 0.5, delay: 0.2 }}
                />
                <motion.path
                  d="M 212 206 L 212 224"
                  stroke="#0E77C6"
                  strokeWidth="1.75"
                  initial={shouldReduceMotion ? false : { pathLength: 0 }}
                  animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                  transition={{ duration: 0.5, delay: 0.25 }}
                />
                <motion.path
                  d="M 246 214 C 234 218, 226 222, 222 224"
                  stroke="#0E77C6"
                  strokeWidth="1.75"
                  initial={shouldReduceMotion ? false : { pathLength: 0 }}
                  animate={active ? { pathLength: 1 } : { pathLength: 0 }}
                  transition={{ duration: 0.5, delay: 0.3 }}
                />
              </g>

              <ScatteredToolsGroup variant="mobile" active={active} reduceMotion={shouldReduceMotion} />
              <AxinixHubGroup variant="mobile" cx={212} cy={274} active={active} reduceMotion={shouldReduceMotion} />
              <ConnectedBranchesGroup variant="mobile" active={active} reduceMotion={shouldReduceMotion} />
              <WorkflowSequenceGroup variant="mobile" active={active} reduceMotion={shouldReduceMotion} />
            </svg>
          </div>
        )}

        <ul className="sr-only">
          <li>Disconnected tools: Spreadsheet, Files, Email, Chat, Calendar, and Separate Apps.</li>
          <li>Central Axinix Hub connecting Teams, Approvals, Clients, and Accounts.</li>
          <li>Illustrative workflow: Create, Review and Approve, Get It Done, Keep Records.</li>
        </ul>
      </motion.div>
    </section>
  );
}

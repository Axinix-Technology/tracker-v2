import { useEffect, useRef, useState } from "react";
import { validateToken } from "../context/authProvider";

/**
 * SplashScreen — shown on first visit or after the configured cooldown interval.
 * Runs validateToken() in parallel with a crisp 1.2s WorkHub brand reveal.
 */
const SplashScreen = ({ onFinish }) => {
  const [fading, setFading] = useState(false);
  const validatedCtxRef = useRef(null);
  const timerDoneRef = useRef(false);
  const validationDoneRef = useRef(false);

  const finishIfReady = () => {
    if (timerDoneRef.current && validationDoneRef.current) {
      setFading(true);
      setTimeout(() => onFinish(validatedCtxRef.current), 180);
    }
  };

  useEffect(() => {
    let active = true;
    validateToken().then((result) => {
      if (!active) return;
      validatedCtxRef.current = result.valid ? (result.context ?? null) : null;
      validationDoneRef.current = true;
      finishIfReady();
    });

    const minTimer = setTimeout(() => {
      if (!active) return;
      timerDoneRef.current = true;
      finishIfReady();
    }, 1200);

    return () => {
      active = false;
      clearTimeout(minTimer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-canvas text-ink transition-opacity duration-200 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
      aria-busy="true"
      aria-label="Loading WorkHub"
    >
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-11 w-11 rounded-[10px] flex items-center justify-center text-white font-bold text-lg tracking-tight"
          style={{ backgroundColor: "var(--brand-solid, #6c3de8)" }}
        >
          W
        </div>
        <div className="text-center">
          <h1 className="text-[18px] font-semibold tracking-tight text-ink">WorkHub</h1>
          <p className="text-[12px] text-ink-muted mt-0.5">Enterprise Workspace</p>
        </div>
        <div className="w-28 h-[2px] rounded-full bg-hairline-soft overflow-hidden mt-2">
          <div
            className="h-full w-1/2 animate-pulse"
            style={{ backgroundColor: "var(--brand-solid, #6c3de8)" }}
          />
        </div>
      </div>
    </div>
  );
};

export default SplashScreen;


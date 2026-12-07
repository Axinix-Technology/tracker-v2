import { BackButton } from "../ui";

/**
 * Full-page form shell (replaces FloatingCard for forms).
 */
const FormPageLayout = ({
  title,
  subtitle,
  backTo,
  onBack,
  children,
  maxWidth = "max-w-4xl",
  embedded = false,
}) => {
  return (
    <div className="w-full text-ink px-4 py-3 sm:px-6 sm:py-4 bg-canvas min-h-full">
      <div className={`mx-auto ${maxWidth} w-full`}>
        <div className="pb-3 mb-4 border-b border-line">
          <BackButton fallback={backTo} onBack={onBack} className="mb-1.5" />
          <h1 className="text-xl font-bold text-ink tracking-tight">{title}</h1>
          {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
        </div>

        {embedded ? children : <div className="pt-1">{children}</div>}
      </div>
    </div>
  );
};

export default FormPageLayout;

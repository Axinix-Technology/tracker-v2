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
  maxWidth = "max-w-7xl",
  embedded = false,
}) => {
  return (
    <div className="w-full text-ink py-1 px-1 sm:px-2">
      <div className={`mx-auto ${maxWidth} w-full`}>
        <div className="mb-4">
          <BackButton fallback={backTo} onBack={onBack} className="mb-2" />
          <h1 className="text-xl font-bold text-ink tracking-tight">{title}</h1>
          {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
        </div>

        {embedded ? children : <div className="tracker-card-plain !border-l-0 p-4 sm:p-5">{children}</div>}
      </div>
    </div>
  );
};

export default FormPageLayout;

import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNavigationDirection } from '../../context/navigationContext';

export default function BackButton({
  fallback = '/',
  label = 'Back',
  onBack,
  className = '',
}) {
  const navigate = useNavigate();
  const { markBackNavigation } = useNavigationDirection();

  const handleClick = () => {
    markBackNavigation();
    if (onBack) {
      onBack();
    } else if (fallback) {
      navigate(fallback);
    } else {
      navigate(-1);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer ${className}`}
    >
      <ArrowLeft className="h-4 w-4" />
      <span>{label}</span>
    </button>
  );
}

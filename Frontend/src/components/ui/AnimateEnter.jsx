export default function AnimateEnter({
  children,
  type = 'fade-up',
  delay = 0,
  className = '',
}) {
  const animClass = type === 'fade' ? 'animate-fade-in' : 'animate-enter-fade-up';
  return (
    <div
      className={`${animClass} ${className}`}
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

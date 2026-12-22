function LoadingSpinner({ fullScreen = false, message = 'Loading...' }) {
  return (
    <div className={`loading-center${fullScreen ? ' loading-fullscreen' : ''}`}>
      <div className="spinner" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export default LoadingSpinner;

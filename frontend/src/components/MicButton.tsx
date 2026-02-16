interface MicButtonProps {
  active?: boolean;
  onClick: () => void;
  large?: boolean;
}

const MicButton = ({ active, onClick, large }: MicButtonProps) => {
  const size = large ? 80 : 64; // Slightly larger for the FAB look
  return (
    <div className="relative group">
      {active && (
        <div className="absolute inset-[-6px] rounded-[24px] bg-paytm-cyan/30 animate-pulse-ring" />
      )}
      <button
        onClick={onClick}
        className={`
          flex items-center justify-center 
          bg-gradient-to-b from-paytm-cyan to-paytm-cyan-dark 
          text-white border-none cursor-pointer 
          rounded-[20px] shadow-lg shadow-cyan-500/40
          transition-transform active:scale-95 
          z-10 relative
        `}
        style={{ width: size, height: size }}
      >
        <svg width={size * 0.45} height={size * 0.45} viewBox="0 0 24 24" fill="white">
          <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
          <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
        </svg>
      </button>
    </div>
  );
};

export default MicButton;

interface AvatarProps {
  letter: string;
  color: string;
  size?: number;
}

const Avatar = ({ letter, color, size = 48 }: AvatarProps) => (
  <div
    className="rounded-full flex items-center justify-center text-white font-bold shrink-0"
    style={{
      width: size,
      height: size,
      backgroundColor: color,
      fontSize: size * 0.45,
    }}
  >
    {letter}
  </div>
);

export default Avatar;

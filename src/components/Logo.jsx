// The Athletic Formula logo. variant "mark" = AF monogram only, "full" = monogram + name.
export default function Logo({ variant = 'mark', className = 'h-7' }) {
  return <img src={variant === 'full' ? '/logo-full.png' : '/logo-mark.png'} alt="Athletic Formula" className={`w-auto ${className}`} draggable="false" />
}

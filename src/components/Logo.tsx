type LogoProps = {
  size?: number;
};

/** Duas cortinas se abrindo, com a luz do palco no meio. */
export function CurtainMark({ size = 34 }: LogoProps) {
  return (
    <svg
      className="curtain-mark"
      width={size}
      height={size}
      viewBox="0 0 34 34"
      aria-hidden="true"
    >
      <path d="M3 3h12.4c-.3 9.6-3.4 17.4-9 22.6V31H3z" />
      <path d="M31 3H18.6c.3 9.6 3.4 17.4 9 22.6V31H31z" />
      <path className="curtain-mark-light" d="M17 12.5 22.6 31H11.4z" />
    </svg>
  );
}

function Logo() {
  return (
    <div className="logo">
      <CurtainMark />
      <strong>StageManager</strong>
    </div>
  );
}

export default Logo;

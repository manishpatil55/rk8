const TEN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** a count whose digits roll to the next number when it changes */
export function Odometer({ value }: { value: number }) {
  const digits = [...String(value)];
  return (
    <>
      <span className="sr-only">{value}</span>
      <span aria-hidden className="rk8-odo">
        {digits.map((d, i) => (
          // counted from the right, so the ones stay the ones when a digit is added
          <span key={digits.length - i} style={{ transform: `translateY(${-1.2 * Number(d)}em)` }}>
            {TEN.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </span>
        ))}
      </span>
    </>
  );
}

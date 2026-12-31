"use client";

/** a key that opens the file picker. The field itself is hidden, but it is what
 *  the keyboard lands on, and the key shows the outline for it. */
export function FileButton({
  onPick, accept, multiple, className = "rk8-btn-ghost", label, children,
}: {
  onPick: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  className?: string;
  /** when the words on the key don't say enough on their own */
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`${className} cursor-pointer`}>
      {children}
      <input
        type="file" accept={accept} multiple={multiple} aria-label={label} className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length > 0) onPick(files);
        }}
      />
    </label>
  );
}

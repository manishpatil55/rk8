"use client";

import { flushSync } from "react-dom";
import { useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";

const WIDTH = 256;
const EDGE = 16;

export interface PopMenuHandle {
  open: () => void;
}

/**
 * A menu that grows out of its button and goes back into it. It lies in the
 * browser's own top layer, so no shelf or panel can cut it off, and the browser
 * closes it on Escape or a press elsewhere.
 */
export function PopMenu({
  label, icon = "dots", className = "", room = 240, handle, children,
}: {
  label: string;
  icon?: IconName;
  className?: string;
  /** how tall it gets, about: with less space below it opens upwards */
  room?: number;
  handle?: React.Ref<PopMenuHandle>;
  /** drawn only while it is open */
  children: React.ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // what is in it stays until it has gone back into its button
  const [drawn, setDrawn] = useState(false);
  useImperativeHandle(handle, () => ({ open: () => menu.current?.showPopover() }), []);

  /** lay it over the button, with its opening shape exactly the button's */
  const place = () => {
    const b = button.current!.getBoundingClientRect();
    const m = menu.current!;
    const { clientWidth, clientHeight } = document.documentElement;
    const left = Math.max(EDGE, Math.min(b.right - WIDTH, clientWidth - WIDTH - EDGE));
    const up = clientHeight - b.top < room && b.bottom > room;
    const [near, far] = ["0px", `calc(100% - ${b.height}px)`];
    m.style.left = `${left}px`;
    m.style.top = up ? "auto" : `${b.top}px`;
    m.style.bottom = up ? `${clientHeight - b.bottom}px` : "auto";
    m.style.setProperty(
      "--from",
      `inset(${up ? far : near} ${left + WIDTH - b.right}px ${up ? near : far} ${b.left - left}px round 8px)`,
    );
  };

  useEffect(() => {
    if (!open) {
      const t = window.setTimeout(() => setDrawn(false), 260);
      return () => window.clearTimeout(t);
    }
    const close = () => menu.current?.hidePopover();
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const step = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return menu.current?.hidePopover();
    const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const items = [...menu.current!.querySelectorAll<HTMLElement>("a,button")];
    const now = items.indexOf(document.activeElement as HTMLElement);
    items[(now + by + items.length) % items.length]?.focus();
  };

  return (
    <>
      <button
        ref={button} type="button" popoverTarget={id} aria-label={label} aria-expanded={open}
        className={className}
      >
        <Icon name={icon} size={20} />
      </button>
      <div
        ref={menu} id={id} popover="auto" aria-label={label} data-nav-scope={open ? "" : undefined}
        className="rk8-menu" style={{ width: WIDTH }} onKeyDown={step}
        onBeforeToggle={(e) => {
          if (e.newState !== "open") return;
          place();
          flushSync(() => {
            setOpen(true);
            setDrawn(true);
          });
        }}
        onToggle={(e) => {
          if (e.newState === "open") menu.current?.querySelector<HTMLElement>("a,button")?.focus();
          else setOpen(false);
        }}
      >
        <div>{drawn && children}</div>
      </div>
    </>
  );
}

/** put away the menu this element is in */
export const closeMenu = (el: Element) => el.closest<HTMLElement>("[popover]")?.hidePopover();

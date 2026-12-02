import { useRef, useState } from "react";
import { defaultDrawerWidth } from "@/studio/components/workflow/pricingDrawerWidth";

export function useResizableDrawerWidth(initialWidth = defaultDrawerWidth()) {
  const [drawerWidth, setDrawerWidth] = useState(initialWidth);
  const isResizing = useRef(false);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      const newW = window.innerWidth - ev.clientX;
      setDrawerWidth(Math.max(320, Math.min(Math.round(window.innerWidth * 0.92), newW)));
    };
    const onUp = () => {
      isResizing.current = false;
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return { drawerWidth, startResize };
}

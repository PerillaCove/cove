import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/** Keep exiting content out of the accessibility tree while its space closes. */
export default function Disclosure({
  open,
  id,
  children,
}: {
  open: boolean;
  id?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <div id={id} aria-hidden={!open}>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className="pt-disclosure"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: "easeOut" }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
export default function Drawer({ open, onClose, title, side, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (open && !ref.current.open) ref.current.showModal();
    else if (!open && ref.current.open) ref.current.close();
  }, [open]);
  return <dialog ref={ref} className={side ? 'drawer drawer-' + side : 'drawer'} aria-label={title} onClose={onClose}>
    <div className="drawer-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close"><X size={22} /></button></div>
    {children}
  </dialog>;
}

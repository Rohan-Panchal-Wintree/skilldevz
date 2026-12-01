import { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useData } from "../hooks/useData";
import { useCurrency } from "../context/Currency";
import { coursePath, money } from "../utils/format";
import { ErrorBox, Loading } from "./UI";

export default function CoursesMenu({ onNavigate }) {
  const [openedAt, setOpenedAt] = useState(null);
  const { key } = useLocation();
  const open = openedAt === key;
  const root = useRef(null);
  const trigger = useRef(null);
  const catalog = useData(open ? "/courses" : null);
  const { currency } = useCurrency();

  useEffect(() => {
    if (!open) return;
    function closeOutside(event) {
      if (!root.current?.contains(event.target)) setOpenedAt(null);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpenedAt(null);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function select() {
    setOpenedAt(null);
    onNavigate();
  }

  return (
    <div className="courses-control" ref={root}>
      <button
        ref={trigger}
        className="courses-trigger"
        type="button"
        aria-expanded={open}
        aria-controls="courses-mega-menu"
        onClick={() => setOpenedAt(open ? null : key)}
      >
        Courses <ChevronDown size={16} />
      </button>
      <div className="mega-menu" id="courses-mega-menu" hidden={!open}>
        {open && (
          <>
            <section className="mega-content">
              <h2>Available courses</h2>
              {catalog.loading && !catalog.data && (
                <Loading>Loading courses…</Loading>
              )}
              <ErrorBox error={catalog.error} retry={catalog.reload} />
              <div className="mega-grid">
                {catalog.data?.map((course) => (
                  <Link
                    className="mega-course"
                    key={course.slug}
                    to={coursePath(course)}
                    onClick={select}
                  >
                    <span className="icon-box">
                      <BookOpen size={19} />
                    </span>
                    <span>
                      <b>{course.title}</b>
                      <small>
                        {course.level} ·{" "}
                        {money(course.prices[currency], currency)}
                      </small>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
            <div className="mega-footer">
              <Link className="text-button" to="/courses" onClick={select}>
                View all courses
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

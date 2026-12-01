import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate, makeUtcDate, parseDate, todayUtc } from '../engine/dateUtils';

interface DateInputProps {
  label: string;
  value: string;
  onChange: (nextVal: string) => void;
  placeholder?: string;
}

const WEEKDAYS_TR = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];
const MONTHS_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

export const DateInput: React.FC<DateInputProps> = ({
  label,
  value,
  onChange,
  placeholder = 'GG.AA.YYYY',
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const parsed = useMemo(() => parseDate(value), [value]);
  const initialRef = parsed ?? todayUtc();

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(initialRef.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialRef.getUTCMonth()); // 0-11

  useEffect(() => {
    if (parsed) {
      setViewYear(parsed.getUTCFullYear());
      setViewMonth(parsed.getUTCMonth());
    }
  }, [parsed]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const years = useMemo(() => {
    const maxYear = new Date().getFullYear() + 5;
    const arr: number[] = [];
    for (let y = maxYear; y >= 1920; y--) {
      arr.push(y);
    }
    return arr;
  }, []);

  const calendarCells = useMemo(() => {
    const firstDayUtc = makeUtcDate(viewYear, viewMonth + 1, 1);
    // Mon=0 .. Sun=6
    const startOffset = (firstDayUtc.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<{ day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectDay = (day: number) => {
    const dt = makeUtcDate(viewYear, viewMonth + 1, day);
    onChange(formatDate(dt));
    setOpen(false);
  };

  const today = todayUtc();
  const isSelected = (day: number) =>
    parsed !== null &&
    parsed.getUTCFullYear() === viewYear &&
    parsed.getUTCMonth() === viewMonth &&
    parsed.getUTCDate() === day;

  const isToday = (day: number) =>
    today.getUTCFullYear() === viewYear &&
    today.getUTCMonth() === viewMonth &&
    today.getUTCDate() === day;

  return (
    <div className="field date-picker-wrap" ref={wrapRef}>
      <label>{label}</label>
      <div className="date-pair-input">
        <input
          type="text"
          className="input"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="icon-btn date-cal-btn"
          title={label}
          aria-label={label}
          onClick={() => setOpen((prev) => !prev)}
        >
          <Calendar size={16} />
        </button>
      </div>

      {open && (
        <div className="calendar-popover" role="dialog" aria-label={label}>
          <div className="cal-header">
            <button type="button" className="cal-nav-btn" onClick={handlePrevMonth} title="Önceki Ay">
              <ChevronLeft size={16} />
            </button>

            <div className="cal-selects">
              <select
                className="cal-select"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
              >
                {MONTHS_TR.map((mName, idx) => (
                  <option key={mName} value={idx}>
                    {mName}
                  </option>
                ))}
              </select>
              <select
                className="cal-select"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button type="button" className="cal-nav-btn" onClick={handleNextMonth} title="Sonraki Ay">
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="cal-weekdays">
            {WEEKDAYS_TR.map((w) => (
              <div key={w} className="cal-weekday">
                {w}
              </div>
            ))}
          </div>

          <div className="cal-grid">
            {calendarCells.map((cell, idx) =>
              cell.day === null ? (
                <div key={`empty-${idx}`} className="cal-empty" />
              ) : (
                <button
                  key={cell.day}
                  type="button"
                  className={`cal-day ${isSelected(cell.day) ? 'selected' : ''} ${
                    isToday(cell.day) ? 'today' : ''
                  }`}
                  onClick={() => selectDay(cell.day!)}
                >
                  {cell.day}
                </button>
              )
            )}
          </div>

          <div className="cal-footer">
            <button
              type="button"
              className="cal-foot-btn"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
            >
              Temizle
            </button>
            <button
              type="button"
              className="cal-foot-btn primary"
              onClick={() => {
                onChange(formatDate(today));
                setOpen(false);
              }}
            >
              Bugün
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

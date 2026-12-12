import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  formatDatesFromGregorian,
  getBanglaCalendarDate,
  GREGORIAN_MONTHS_BN,
  GREGORIAN_MONTHS_EN,
  parseIsoDateString,
  toBengaliDigits,
  toIsoDateString,
} from '../constants';

interface EnglishDateCalendarPickerProps {
  selectedIsoDate: string;
  onSelectDate: (result: { dateEn: string; dateBn: string; isoDate: string }) => void;
}

const WEEKDAYS_SHORT_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

export const EnglishDateCalendarPicker: React.FC<EnglishDateCalendarPickerProps> = ({
  selectedIsoDate,
  onSelectDate,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialDate = parseIsoDateString(selectedIsoDate) || new Date();
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  useEffect(() => {
    const parsed = parseIsoDateString(selectedIsoDate);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  }, [selectedIsoDate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const today = new Date();
  const todayIso = toIsoDateString(today);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const calendarCells: Array<Date | null> = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    calendarCells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    calendarCells.push(new Date(viewYear, viewMonth, day));
  }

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

  const handlePickDate = (date: Date) => {
    onSelectDate(formatDatesFromGregorian(date));
    setIsOpen(false);
  };

  const currentYear = today.getFullYear();
  const yearOptions: number[] = [];
  for (let y = currentYear - 15; y <= currentYear + 15; y++) {
    yearOptions.push(y);
  }
  if (!yearOptions.includes(viewYear)) {
    yearOptions.push(viewYear);
    yearOptions.sort((a, b) => a - b);
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title="ক্যালেন্ডার থেকে খ্রিস্টাব্দ তারিখ নির্বাচন করুন (বঙ্গাব্দ স্বয়ংক্রিয়ভাবে বসবে)"
        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">ক্যালেন্ডার</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 mt-1.5 w-80 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg shadow-xl p-3 space-y-2.5">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                খ্রিস্টাব্দ তারিখ নির্বাচন (Calendar)
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                তারিখ বাছাই করলে বঙ্গাব্দ স্বয়ংক্রিয়ভাবে বসবে
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
              aria-label="বন্ধ করুন"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Month & Year Navigation */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="পূর্ববর্তী মাস"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1 flex-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="flex-1 px-1.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
              >
                {GREGORIAN_MONTHS_EN.map((enName, idx) => (
                  <option key={enName} value={idx}>
                    {GREGORIAN_MONTHS_BN[idx]} ({enName.slice(0, 3)})
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="w-20 px-1.5 py-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="পরবর্তী মাস"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS_SHORT_BN.map((wd, idx) => (
              <div
                key={wd}
                className={`text-[10px] font-semibold py-0.5 ${
                  idx === 5 || idx === 6
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cellDate, index) => {
              if (!cellDate) {
                return <div key={`empty_${index}`} className="h-9" />;
              }
              const cellIso = toIsoDateString(cellDate);
              const isSelected = selectedIsoDate === cellIso;
              const isToday = todayIso === cellIso;
              const bnInfo = getBanglaCalendarDate(cellDate);

              return (
                <button
                  key={cellIso}
                  type="button"
                  onClick={() => handlePickDate(cellDate)}
                  title={`${toBengaliDigits(cellDate.getDate())} ${GREGORIAN_MONTHS_BN[cellDate.getMonth()]} ${toBengaliDigits(cellDate.getFullYear())} খ্রি. • ${bnInfo.formatted}`}
                  className={`h-9 rounded flex flex-col items-center justify-center leading-tight transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-700 text-white font-bold shadow-xs'
                      : isToday
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-500 font-semibold'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span className="text-xs">{cellDate.getDate()}</span>
                  <span
                    className={`text-[9px] ${
                      isSelected
                        ? 'text-emerald-100'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {toBengaliDigits(bnInfo.day)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Footer: Quick Native Date Jump & Today Button */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input
              type="date"
              value={selectedIsoDate}
              onChange={(e) => {
                const parsed = parseIsoDateString(e.target.value);
                if (parsed) {
                  handlePickDate(parsed);
                }
              }}
              aria-label="তারিখ নির্বাচন করুন"
              className="px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200"
            />
            <button
              type="button"
              onClick={() => handlePickDate(new Date())}
              className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
            >
              আজকের তারিখ
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

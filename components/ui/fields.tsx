"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";
import DatePicker, { DateObject } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import gregorian from "react-date-object/calendars/gregorian";
import persianFa from "react-date-object/locales/persian_fa";
import gregorianEn from "react-date-object/locales/gregorian_en";
import { Input } from "./primitives";
import { displayMoney, moneyDigits } from "./money";

type MoneyProps = Omit<ComponentProps<"input">, "value" | "defaultValue" | "type" | "onChange" | "ref"> & {
  value: string;
  onChange: (digits: string) => void;
  unit: "ریال" | "تومان";
};

export function MoneyInput({ value, onChange, unit, name, ...props }: MoneyProps) {
  const field = useRef<HTMLInputElement>(null);
  const trailing = useRef<number | null>(null);
  const formatted = displayMoney(value);

  useLayoutEffect(() => {
    if (trailing.current === null) return;
    let pos = formatted.length;
    let remaining = trailing.current;
    while (pos && remaining > 0) {
      if (formatted[--pos] !== "٬") remaining--;
    }
    field.current?.setSelectionRange(pos, pos);
    trailing.current = null;
  }, [formatted]);

  return <div className="relative">
    <Input {...props} ref={field} dir="ltr" inputMode="numeric" className={`pr-16 text-left tabular-nums ${props.className ?? ""}`}
      value={formatted} onChange={event => {
        const input = event.currentTarget;
        const digits = moneyDigits(input.value);
        if (digits === null) return;
        const cursor = input.selectionStart ?? input.value.length;
        if (digits === value) {
          if (input.value.length < formatted.length) {
            input.value = formatted;
            input.setSelectionRange(cursor, cursor);
          }
          return;
        }
        trailing.current = input.value.slice(cursor).replace(/[,٬]/g, "").length;
        onChange(digits);
      }} />
    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted">{unit}</span>
    {name && <input type="hidden" name={name} disabled={props.disabled} value={value} />}
  </div>;
}

const toPersian = (date: string) => new DateObject({ date, format: "YYYY-MM-DD", calendar: gregorian, locale: gregorianEn }).convert(persian, persianFa);

export function PersianDatePicker({ id, value, onChange, min, max, placeholder = "انتخاب تاریخ", disabled }: {
  id: string; value: string; onChange: (isoDate: string) => void;
  min?: string; max?: string; placeholder?: string; disabled?: boolean;
}) {
  return <DatePicker id={id} value={value ? toPersian(value) : null}
    onChange={date => onChange(date?.isValid ? new DateObject(date).convert(gregorian, gregorianEn).format("YYYY-MM-DD") : "")}
    minDate={min ? toPersian(min) : undefined} maxDate={max ? toPersian(max) : undefined}
    calendar={persian} locale={persianFa} format="YYYY/MM/DD"
    inputClass="hs-field" containerClassName="w-full" editable={false}
    placeholder={placeholder} disabled={disabled} />;
}

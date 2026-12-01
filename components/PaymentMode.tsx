"use client";
import { CalendarDays, Send } from "lucide-react";
import "./payment-mode.css";

export type PaymentModeValue = "now" | "plan";
export default function PaymentMode({value, onChange, label = (s) => s}: {
  value: PaymentModeValue;
  onChange: (mode: PaymentModeValue) => void;
  label?: (s: string) => string;
}) {
  return <fieldset className="payment-mode">
    <legend>{label("Payment mode")}</legend>
    {(["now", "plan"] as const).map(mode => {
      const Icon = mode === "now" ? Send : CalendarDays;
      return <button type="button" key={mode} aria-pressed={value === mode} onClick={() => onChange(mode)}>
        <Icon size={17} aria-hidden="true" />
        {label(mode === "now" ? "Pay now" : "Plan with reserve")}
      </button>;
    })}
  </fieldset>;
}

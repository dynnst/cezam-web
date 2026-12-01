import React from 'react';
import { fromInputDateValue, toInputDateValue } from '../engine/dateUtils';

interface DateInputProps {
  label: string;
  value: string;
  onChange: (nextVal: string) => void;
  placeholder?: string;
}

export const DateInput: React.FC<DateInputProps> = ({
  label,
  value,
  onChange,
  placeholder = 'GG.AA.YYYY',
}) => {
  const isoValue = toInputDateValue(value);

  return (
    <div className="field">
      <label>{label}</label>
      <div className="date-pair-input">
        <input
          type="text"
          className="input"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          type="date"
          className="input date-native-picker"
          value={isoValue}
          title={label}
          onChange={(e) => {
            const converted = fromInputDateValue(e.target.value);
            if (converted) onChange(converted);
          }}
        />
      </div>
    </div>
  );
};

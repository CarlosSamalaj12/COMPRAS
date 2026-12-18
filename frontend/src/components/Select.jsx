import { forwardRef } from 'react';
import { ChevronDown } from 'lucide-react';

export const Select = forwardRef(function Select(
  { className = '', invalid = false, placeholder, children, ...rest },
  ref
) {
  return (
    <div className={`select-wrap ${className}`.trim()}>
      <select ref={ref} className={`select ${invalid ? 'input-invalid' : ''}`.trim()} {...rest}>
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {children}
      </select>
      <ChevronDown size={17} className="select-chevron" aria-hidden="true" />
    </div>
  );
});

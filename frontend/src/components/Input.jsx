import { forwardRef } from 'react';

export const Input = forwardRef(function Input({ className = '', invalid = false, ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={`input ${invalid ? 'input-invalid' : ''} ${className}`.trim()}
      {...rest}
    />
  );
});

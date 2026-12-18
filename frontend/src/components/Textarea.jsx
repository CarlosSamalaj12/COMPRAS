import { forwardRef } from 'react';

export const Textarea = forwardRef(function Textarea({ className = '', invalid = false, rows = 3, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={`textarea ${invalid ? 'input-invalid' : ''} ${className}`.trim()}
      {...rest}
    />
  );
});

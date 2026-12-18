import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../../store/authStore.js';

export function useLoginForm() {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const loginLoading = useAuthStore((state) => state.loginLoading);
  const serverError = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);

  const [values, setValues] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const setField = (field, value) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setFieldErrors((previous) => ({ ...previous, [field]: undefined }));
    clearError();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = {};
    if (!values.email.trim()) errors.email = 'Ingresa tu correo.';
    if (!values.password) errors.password = 'Ingresa tu contraseña.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      await login(values.email.trim(), values.password);
      navigate('/requests', { replace: true });
    } catch {
      // El mensaje se muestra desde el store (serverError).
    }
  };

  return {
    values,
    setField,
    fieldErrors,
    showPassword,
    toggleShowPassword: () => setShowPassword((previous) => !previous),
    handleSubmit,
    loginLoading,
    serverError
  };
}

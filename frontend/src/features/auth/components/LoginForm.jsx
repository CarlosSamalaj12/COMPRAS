import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Fingerprint, Info, LogIn } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Field } from '../../../components/Field.jsx';
import { Input } from '../../../components/Input.jsx';
import { useAuthStore } from '../../../store/authStore.js';
import { toast } from '../../../store/toastStore.js';
import { useLoginForm } from '../hooks/useLoginForm.js';
import {
  formatPasskeyError,
  getBiometricEnvironment,
  passkeyApi
} from '../services/passkeyService.js';

export function LoginForm() {
  const navigate = useNavigate();
  const loginWithSession = useAuthStore((state) => state.loginWithSession);
  const biometricEnv = useMemo(() => getBiometricEnvironment(), []);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [biometricError, setBiometricError] = useState('');

  const {
    values,
    setField,
    fieldErrors,
    showPassword,
    toggleShowPassword,
    handleSubmit,
    loginLoading,
    serverError
  } = useLoginForm();

  const handleBiometricLogin = async () => {
    if (biometricLoading || loginLoading) return;
    setBiometricError('');
    setBiometricLoading(true);
    try {
      const session = await passkeyApi.authenticate();
      loginWithSession(session);
      toast.success(`Bienvenido, ${session.user.name}.`);
      navigate('/requests', { replace: true });
    } catch (error) {
      setBiometricError(formatPasskeyError(error));
    } finally {
      setBiometricLoading(false);
    }
  };

  const activeError = biometricError || serverError;

  return (
    <form className="login-form" onSubmit={handleSubmit} noValidate>
      {activeError ? (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <p>{activeError}</p>
        </div>
      ) : null}

      {biometricEnv.supported && biometricEnv.secureDomain ? (
        <div className="biometric-login-block">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            full
            className="biometric-login-btn"
            loading={biometricLoading}
            disabled={loginLoading}
            onClick={handleBiometricLogin}
          >
            {!biometricLoading ? <Fingerprint size={20} aria-hidden="true" /> : null}
            <span>{biometricLoading ? 'Verificando…' : `Ingresar con ${biometricEnv.label}`}</span>
          </Button>
          <div className="login-divider" role="separator">
            <span>o con correo y contraseña</span>
          </div>
        </div>
      ) : biometricEnv.supported && !biometricEnv.secureDomain ? (
        <div className="biometric-https-note">
          <Info size={15} aria-hidden="true" />
          <span>{biometricEnv.reason}</span>
        </div>
      ) : null}

      <Field label="Correo electrónico" htmlFor="login-email" required error={fieldErrors.email}>
        <Input
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username webauthn"
          placeholder="nombre@empresa.com"
          value={values.email}
          onChange={(event) => {
            setBiometricError('');
            setField('email', event.target.value);
          }}
          invalid={Boolean(fieldErrors.email)}
          autoFocus
        />
      </Field>

      <Field label="Contraseña" htmlFor="login-password" required error={fieldErrors.password}>
        <div className="password-wrap">
          <Input
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Tu contraseña"
            value={values.password}
            onChange={(event) => {
              setBiometricError('');
              setField('password', event.target.value);
            }}
            invalid={Boolean(fieldErrors.password)}
          />
          <button
            type="button"
            className="password-toggle"
            onClick={toggleShowPassword}
            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </Field>

      <Button type="submit" size="lg" full loading={loginLoading} disabled={biometricLoading}>
        {loginLoading ? 'Ingresando…' : 'Iniciar sesión'}
        {!loginLoading ? <LogIn size={18} aria-hidden="true" /> : null}
      </Button>
    </form>
  );
}

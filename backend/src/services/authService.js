import bcrypt from 'bcryptjs';
import { userModel } from '../models/userModel.js';
import { signAccessToken } from '../utils/tokens.js';
import { AppError, unauthorized } from '../utils/AppError.js';

export const passwordService = {
  hash: (plain) => bcrypt.hash(plain, 10),
  compare: (plain, hash) => bcrypt.compare(plain, hash)
};

export const authService = {
  async login({ email, password }) {
    const user = userModel.findByEmailWithPassword(email.trim().toLowerCase());
    const validPassword = user ? await bcrypt.compare(password, user.passwordHash) : false;

    if (!user || !validPassword) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.');
    }
    if (!user.active) {
      throw new AppError(403, 'USER_INACTIVE', 'Tu usuario está desactivado. Contacta al administrador.');
    }

    const { passwordHash: _passwordHash, ...safeUser } = user;
    return { token: signAccessToken(safeUser), user: safeUser };
  },

  getMe(userId) {
    const user = userModel.findById(userId);
    if (!user || !user.active) throw unauthorized('La sesión ya no es válida.');
    return user;
  }
};

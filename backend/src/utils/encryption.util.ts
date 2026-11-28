import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { ENV } from '@/config/env.validation';
import { randomNumber, randomString } from './random.utils';
import { IUserToken } from '@/types/auth.type';

// Encryption Util
export class EncryptionUtil {
  constructor(
    private readonly secretKey = ENV.SECURITY.SUPER_SECRET_KEY,
    private readonly tokenExpiration = ENV.SECURITY.SESSION_TOKEN_EXPIRATION,
  ) {}

  /**
   * Utility references exposed through the encryption util.
   * These methods are aliases to shared helper utilities. They are referenced
   * here so subclasses can use them directly (via `this.*`) without repeatedly
   * importing the same helpers in every service.
   *
   * Purpose:
   * - Reduce repetitive imports across services
   * - Provide a consistent utility access layer
   * - Keep commonly used helpers centralized in the base class
   */
  randomString = randomString;
  randomNumber = randomNumber;

  // Hash Password
  async hashPassword(password: string, salt: 10 | 20 = 10): Promise<string> {
    const genSalt = await bcrypt.genSalt(salt);
    return bcrypt.hash(password, genSalt);
  }

  // Compare Password
  async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  // Create Hash
  createHash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  tokenExpiresInSeconds(): number {
    return Math.floor(this.tokenExpiration / 1000);
  }

  // Sign JWT Token. jsonwebtoken treats a numeric expiresIn as seconds.
  async signJwtToken(payload: IUserToken): Promise<string> {
    return jwt.sign(payload, this.secretKey, {
      expiresIn: this.tokenExpiresInSeconds(),
    });
  }

  // Verify JWT Token
  async verifyJwtToken(token: string): Promise<IUserToken> {
    return jwt.verify(token, this.secretKey) as IUserToken;
  }
}

// Export Encryption Instance
export const Encryption = new EncryptionUtil();

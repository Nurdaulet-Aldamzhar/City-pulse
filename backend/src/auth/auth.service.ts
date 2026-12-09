import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  OnModuleInit,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { DatabaseService } from "../core/database.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: number;
  updated_at: number;
}

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  onModuleInit(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
  }

  private async createToken(user: UserRow) {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.created_at,
      },
    };
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const existing = this.db.get<UserRow>(
      "SELECT * FROM users WHERE email = ?",
      email,
    );

    if (existing) {
      throw new ConflictException("Пользователь с таким email уже существует.");
    }

    const now = Date.now();
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const name = dto.name?.trim() || email.split("@")[0];

    this.db.run(
      `INSERT INTO users
        (name, email, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      name,
      email,
      passwordHash,
      now,
      now,
    );

    const user = this.db.get<UserRow>(
      "SELECT * FROM users WHERE email = ?",
      email,
    );

    if (!user) {
      throw new Error("Не удалось создать пользователя.");
    }

    return this.createToken(user);
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = this.db.get<UserRow>(
      "SELECT * FROM users WHERE email = ?",
      email,
    );

    if (!user) {
      throw new UnauthorizedException("Неверный email или пароль.");
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.password_hash,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException("Неверный email или пароль.");
    }

    return this.createToken(user);
  }

  getProfile(userId: number) {
    const user = this.db.get<UserRow>(
      "SELECT * FROM users WHERE id = ?",
      userId,
    );

    if (!user) {
      throw new UnauthorizedException("Пользователь не найден.");
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.created_at,
    };
  }
}

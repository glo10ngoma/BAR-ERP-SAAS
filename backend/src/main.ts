import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { AppModule } from './app.module';
import { BusinessErrorFilter } from './common/filters/business-error.filter';

function loadLocalEnvIfNeeded() {
  if (process.env.DATABASE_URL) return;

  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) return;

  const raw = readFileSync(envPath, 'utf8');
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;

    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^"|"$|^'|'$/g, '');
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function ensureCriticalEnv() {
  loadLocalEnvIfNeeded();
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL manquante');
  }
}

async function bootstrap() {
  ensureCriticalEnv();

  const app = await NestFactory.create(AppModule);
  const isProduction = process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production';

  app.setGlobalPrefix('api/v1');
  const allowedOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (isProduction && allowedOrigins.length === 0) {
    throw new Error('CORS_ORIGINS_REQUIRED_IN_PRODUCTION');
  }

  app.enableCors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.use((_req: any, res: any, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.useGlobalFilters(new BusinessErrorFilter());

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  const config = new DocumentBuilder()
    .setTitle('BAR ERP SAAS API')
    .setDescription('API REST NestJS pour BAR ERP SAAS multi-tenant')
    .setVersion('1.0')
    .addTag('auth')
    .addTag('users')
    .addTag('roles')
    .addTag('permissions')
    .addTag('sites')
    .addTag('categories')
    .addTag('products')
    .addTag('suppliers')
    .addTag('purchases')
    .addTag('stock')
    .addTag('sales')
    .addTag('pos')
    .addTag('cash')
    .addTag('expenses')
    .addTag('dashboard')
    .addTag('reports')
    .addTag('settings')
    .addTag('audit')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(process.env.PORT || process.env.APP_PORT || 3000);
}

bootstrap();

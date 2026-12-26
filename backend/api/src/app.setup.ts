import type { INestApplication } from '@nestjs/common';
import { cacheHeaders } from './common/cache-headers.js';
import { rawBody } from './common/raw-body.js';
import { createRateLimiter, type RateLimitOptions } from './common/rate-limit.js';
import { securityHeaders } from './common/security-headers.js';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export interface AppSetupOptions {
  corsOrigins: string[];
  enableSwagger: boolean;
  /** Request limits. Left out, no limit is applied (unit tests). */
  rateLimit?: RateLimitOptions;
}

export const API_PREFIX = 'api/v1';
export const SWAGGER_PATH = 'api/docs';

/** Shared by main.ts and the e2e tests so both exercise the same application configuration. */
export function configureApp(app: INestApplication, options: AppSetupOptions): void {
  app.setGlobalPrefix(API_PREFIX);
  app.use(securityHeaders(options.enableSwagger ? SWAGGER_PATH : null));
  if (options.rateLimit) app.use(createRateLimiter(options.rateLimit));
  app.enableCors({
    origin: options.corsOrigins,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'If-None-Match'],
    exposedHeaders: ['ETag'],
  });
  app.use(cacheHeaders);
  // Picture uploads arrive as the raw file (read before the JSON parser, which would skip them).
  app.use(
    `/${API_PREFIX}/admin/images`,
    rawBody(['image/jpeg', 'image/png', 'image/webp'], 2_000_000),
  );
  app.use(`/${API_PREFIX}/me/photo`, rawBody(['image/jpeg', 'image/png', 'image/webp'], 450_000));

  if (options.enableSwagger) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('English Honours Learning Platform API')
        .setDescription(
          'Backend API: academic structure (read-only) and student accounts (Firebase ID token required for /me).',
        )
        .setVersion('0.0.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup(SWAGGER_PATH, app, document);
  }
}

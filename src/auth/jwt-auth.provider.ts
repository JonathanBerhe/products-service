import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtBearerProviderOptions,
  type JwtClaims,
} from '@nestjs/authentication';
import type { AppConfig, AuthConfig } from '../config/configuration.js';
import { parseScopes, type Principal } from './principal.js';

export function verifierOptions(auth: AuthConfig): JwtBearerProviderOptions {
  return {
    realm: 'products-service',
    ...(auth.keySource.kind === 'jwks'
      ? { jwks: auth.keySource.uri }
      : { key: auth.keySource.pem }),
    issuer: auth.issuer,
    audience: auth.audience,
    algorithms: auth.algorithms,
    clockTolerance: auth.clockTolerance,
    required: ['exp', 'sub'],
  };
}

/**
 * Resource-server authentication: verifies `Authorization: Bearer <JWT>` access tokens that an
 * external identity provider signs (signature, `iss`, `aud`, `exp`, `nbf`, algorithm allow-list),
 * then maps the claims to a {@link Principal}. The service never issues tokens.
 */
@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<Principal> {
  constructor(registry: AuthenticationRegistry, config: ConfigService<AppConfig, true>) {
    super(verifierOptions(config.get('auth', { infer: true })));
    registry.registerProvider(this);
  }

  protected validate(claims: JwtClaims): Principal | null {
    if (typeof claims.sub !== 'string' || claims.sub.length === 0) {
      return null;
    }
    const clientId = claims.client_id ?? claims.azp;
    return {
      subject: claims.sub,
      scopes: parseScopes(claims.scope, claims.scp),
      ...(typeof clientId === 'string' ? { clientId } : {}),
    };
  }
}

import { Module } from '@nestjs/common';
import { JwtAuthProvider } from './jwt-auth.provider.js';

/** Credential providers. Each one registers itself with AuthenticationRegistry. */
@Module({
  providers: [JwtAuthProvider],
})
export class AuthModule {}

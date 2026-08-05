import { Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsRepository } from './settings.repository';

@Injectable()
export class SettingsService {
  constructor(private readonly repository: SettingsRepository) {}

  findCurrent(user: AuthUser) {
    return this.repository.findCurrent(user);
  }

  update(user: AuthUser, dto: UpdateSettingsDto) {
    return this.repository.update(user, dto);
  }
}

import { Module } from '@nestjs/common';
import { BankingController, CryptoController } from './assets.controller.js';
import { AssetsService } from './assets.service.js';
@Module({ controllers: [BankingController, CryptoController], providers: [AssetsService] })
export class AssetsModule {}

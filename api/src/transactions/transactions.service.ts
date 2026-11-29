import { HttpStatus, Injectable } from '@nestjs/common';
import { InsufficientQuantityError, replay, type LedgerTx } from '../analytics/cost-basis.js';
import { dec, money, quantity, unitPrice } from '../common/decimal.js';
import { validationFailed } from '../common/validation.js';
import { AppException, ErrorCode, notFound } from '../common/errors.js';
import { Feature } from '../common/features.js';
import { pricePerChi, toChi } from '../common/units.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import type { Prisma, Transaction } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTransactionDto, UpdateTransactionDto } from './transaction.dto.js';

export type TransactionDto = {
  id: string;
  portfolioId: string;
  type: 'BUY' | 'SELL';
  productCode: string;
  quantityChi: string;
  inputQuantity: string;
  inputUnit: 'CHI' | 'CAY' | 'GRAM';
  pricePerChi: string;
  totalAmount: string;
  occurredAt: string;
  note: string | null;
  createdAt: string;
};

export function toTransactionDto(t: Transaction): TransactionDto {
  return {
    id: t.id,
    portfolioId: t.portfolioId,
    type: t.type,
    productCode: t.productCode,
    quantityChi: quantity(t.quantityChi),
    inputQuantity: quantity(t.inputQuantity),
    inputUnit: t.inputUnit,
    pricePerChi: unitPrice(t.pricePerChi),
    totalAmount: money(dec(t.quantityChi).mul(dec(t.pricePerChi))),
    occurredAt: t.occurredAt.toISOString(),
    note: t.note,
    createdAt: t.createdAt.toISOString(),
  };
}

// DB columns are Decimal(18,4) / Decimal(20,4): round the same way before validating the history.
const DB_SCALE = 4;
const normaliseQty = (q: string, unit: CreateTransactionDto['unit']) =>
  toChi(q, unit).toDecimalPlaces(DB_SCALE);
const normalisePrice = (p: string, unit: CreateTransactionDto['priceUnit']) =>
  pricePerChi(p, unit).toDecimalPlaces(DB_SCALE);

type Db = Prisma.TransactionClient;

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async list(userId: string, portfolioId: string): Promise<TransactionDto[]> {
    const owned = await this.prisma.portfolio.count({
      where: { id: portfolioId, userId, assetType: 'GOLD' },
    });
    if (!owned) throw notFound('Portfolio');
    const rows = await this.prisma.transaction.findMany({
      where: { portfolioId, portfolio: { userId } },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toTransactionDto);
  }

  async create(userId: string, portfolioId: string, input: CreateTransactionDto): Promise<TransactionDto> {
    // Resolve account policy before acquiring a row lock to avoid nested pool acquisitions.
    const grant = await this.entitlements.grant(userId, Feature.PortfolioMaxTransactions);
    return this.prisma.$transaction(async (db) => {
      await lockOwnedPortfolio(db, userId, portfolioId);
      const existing = await db.transaction.findMany({ where: { portfolioId } });
      await this.entitlements.assertWithinLimit(
        userId,
        Feature.PortfolioMaxTransactions,
        existing.length,
        grant,
      );
      const quantityChi = normaliseQty(input.quantity, input.unit);
      const price = normalisePrice(input.price, input.priceUnit);
      assertHistoryValid([
        ...existing.map(toLedger),
        {
          id: 'new',
          type: input.type,
          quantityChi,
          pricePerChi: price,
          occurredAt: input.occurredAt,
          createdAt: new Date(),
        },
      ]);
      const row = await db.transaction.create({
        data: {
          portfolioId,
          type: input.type,
          quantityChi: quantityChi.toString(),
          inputQuantity: input.quantity,
          inputUnit: input.unit,
          pricePerChi: price.toString(),
          occurredAt: input.occurredAt,
          note: input.note,
        },
      });
      return toTransactionDto(row);
    });
  }

  async update(userId: string, id: string, patch: UpdateTransactionDto): Promise<TransactionDto> {
    return this.prisma.$transaction(async (db) => {
      const current = await findOwnedTransaction(db, userId, id);
      await lockOwnedPortfolio(db, userId, current.portfolioId);
      const data: Prisma.TransactionUpdateInput = {};
      let quantityChi = dec(current.quantityChi);
      let price = dec(current.pricePerChi);
      if (patch.quantity !== undefined && patch.unit !== undefined) {
        quantityChi = normaliseQty(patch.quantity, patch.unit);
        Object.assign(data, {
          quantityChi: quantityChi.toString(),
          inputQuantity: patch.quantity,
          inputUnit: patch.unit,
        });
      }
      if (patch.price !== undefined && patch.priceUnit !== undefined) {
        price = normalisePrice(patch.price, patch.priceUnit);
        data.pricePerChi = price.toString();
      }
      if (patch.type) data.type = patch.type;
      if (patch.occurredAt) data.occurredAt = patch.occurredAt;
      if (patch.note !== undefined) data.note = patch.note;

      const others = await db.transaction.findMany({
        where: { portfolioId: current.portfolioId, NOT: { id } },
      });
      assertHistoryValid([
        ...others.map(toLedger),
        {
          id,
          type: patch.type ?? current.type,
          quantityChi,
          pricePerChi: price,
          occurredAt: patch.occurredAt ?? current.occurredAt,
          createdAt: current.createdAt,
        },
      ]);
      return toTransactionDto(await db.transaction.update({ where: { id }, data }));
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (db) => {
      const current = await findOwnedTransaction(db, userId, id);
      await lockOwnedPortfolio(db, userId, current.portfolioId);
      const others = await db.transaction.findMany({
        where: { portfolioId: current.portfolioId, NOT: { id } },
      });
      assertHistoryValid(others.map(toLedger));
      await db.transaction.delete({ where: { id } });
    });
  }
}

export function toLedger(
  t: Pick<Transaction, 'id' | 'type' | 'quantityChi' | 'pricePerChi' | 'occurredAt' | 'createdAt'>,
): LedgerTx {
  return {
    id: t.id,
    type: t.type,
    quantityChi: dec(t.quantityChi),
    pricePerChi: dec(t.pricePerChi),
    occurredAt: t.occurredAt,
    createdAt: t.createdAt,
  };
}

/** Row lock so concurrent writes to one portfolio replay against a consistent history. */
async function lockOwnedPortfolio(db: Db, userId: string, portfolioId: string): Promise<void> {
  const rows = await db.$queryRaw<
    { id: string; assetType: string }[]
  >`SELECT id, "assetType" FROM "Portfolio" WHERE id = ${portfolioId} AND "userId" = ${userId} FOR UPDATE`;
  if (rows.length === 0) throw notFound('Portfolio');
  if (rows[0]!.assetType !== 'GOLD')
    throw validationFailed([{ path: 'portfolioId', message: 'requires a GOLD portfolio' }]);
}

async function findOwnedTransaction(db: Db, userId: string, id: string): Promise<Transaction> {
  const tx = await db.transaction.findFirst({ where: { id, portfolio: { userId } } });
  if (!tx) throw notFound('Transaction');
  return tx;
}

function assertHistoryValid(ledger: LedgerTx[]): void {
  try {
    replay(ledger);
  } catch (e) {
    if (e instanceof InsufficientQuantityError) {
      throw new AppException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCode.InsufficientQuantity,
        `This change would sell more gold than held on ${e.occurredAt.toISOString()} (short by ${quantity(e.shortByChi)} chi)`,
        {
          details: {
            transactionId: e.transactionId === 'new' ? null : e.transactionId,
            occurredAt: e.occurredAt.toISOString(),
            shortByChi: quantity(e.shortByChi),
          },
        },
      );
    }
    throw e;
  }
}

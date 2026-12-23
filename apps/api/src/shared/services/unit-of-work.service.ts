import { Injectable } from '@nestjs/common';
import { Prisma } from '@repo/db';
import { AsyncLocalStorage } from 'async_hooks';
import type { ITransactionContext } from '../interfaces/transaction-context.interface';
import { PrismaService } from './prisma.service';

@Injectable()
export class UnitOfWorkService implements ITransactionContext {
  private readonly als = new AsyncLocalStorage<Prisma.TransactionClient>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Runs the provided work within a transaction.
   * If a transaction is already active in the current context, it uses the existing one.
   */
  async runInTransaction<T>(
    work: () => Promise<T>,
    options?: { maxWait?: number; timeout?: number },
  ): Promise<T> {
    const existingTx = this.als.getStore();
    if (existingTx) return work();
    return this.prisma.mainClient.$transaction(async (tx: Prisma.TransactionClient) => {
      return this.als.run(tx, work);
    }, options);
  }

  /**
   * Waits until no other transaction, in this API instance or another, holds the same
   * lock, and keeps it until the current transaction ends.
   */
  async lock(scope: 'album-name' | 'artist-name' | 'album-import' | 'track-audio', key: string) {
    const tx = this.als.getStore();
    if (!tx) {
      throw new Error('A lock can only be taken inside a transaction');
    }
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${scope}), hashtext(${key}))`;
  }

  /**
   * Returns the transactional client if available in the current context.
   */
  getTransactionalClient(): Prisma.TransactionClient | undefined {
    return this.als.getStore();
  }
}
